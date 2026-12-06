#!/usr/bin/env python3
"""Seed the dedicated BIS demo via its local API and isolated Docker database."""

import base64
import json
import os
from pathlib import Path
import subprocess
from urllib.error import HTTPError, URLError
from urllib.parse import urlsplit
from urllib.request import Request, urlopen

API_ROOT = os.environ.get("HOTEL_DEMO_API", "http://localhost:8080/api").rstrip("/")
DB_NAME = "hotel_final_demo"
DB_CONTAINER = os.environ.get("HOTEL_DEMO_DB_CONTAINER", "hotel-bis-final-demo")
SEED_SQL = Path(__file__).with_name("demo-data.sql")


def call(method, path, *, username=None, password=None, data=None):
    headers = {"Content-Type": "application/json"}
    if username is not None:
        token = base64.b64encode(f"{username}:{password}".encode()).decode()
        headers["Authorization"] = f"Basic {token}"
    body = json.dumps(data).encode() if data is not None else None
    try:
        with urlopen(Request(API_ROOT + path, body, headers, method=method), timeout=10) as response:
            raw = response.read()
            return response.status, json.loads(raw) if raw else None
    except HTTPError as response:
        return response.code, None


def seed():
    if os.environ.get("POSTGRES_DB") != DB_NAME:
        raise SystemExit(f"Set POSTGRES_DB={DB_NAME} for a dedicated demo database.")
    api = urlsplit(API_ROOT)
    if api.scheme != "http" or api.hostname not in ("localhost", "127.0.0.1", "::1"):
        raise SystemExit("HOTEL_DEMO_API must identify the isolated local demo backend.")
    db_user = os.environ["POSTGRES_USER"]
    base_command = ["docker", "exec", "-i", DB_CONTAINER, "psql", "-X", "-v", "ON_ERROR_STOP=1",
                    "-U", db_user, "-d", DB_NAME]
    subprocess.run([*base_command, "-Atc", "SELECT current_database()"], check=True)
    status, account = call("GET", "/auth/me", username=os.environ["HOTEL_AUTH_USERNAME"],
                           password=os.environ["HOTEL_AUTH_PASSWORD"])
    if status != 200 or "ADMIN" not in account["roles"]:
        raise SystemExit("The local backend did not recognize the configured demo administrator.")
    username = os.environ.get("HOTEL_DEMO_GUEST_USERNAME", "bis-demo-guest")
    password = os.environ["HOTEL_DEMO_GUEST_PASSWORD"]
    status, profile = call("GET", "/me/profile", username=username, password=password)
    if status == 401:
        status, _ = call("POST", "/account/register", data={
            "username": username, "password": password, "firstName": "Casey",
            "lastName": "Demo", "passportNum": "BISDEMO501", "phoneNum": "7000000501",
        })
        if status != 201:
            raise SystemExit(f"Synthetic guest registration returned HTTP {status}.")
        status, profile = call("GET", "/me/profile", username=username, password=password)
    if status != 200:
        raise SystemExit(f"Synthetic guest profile returned HTTP {status}.")
    with SEED_SQL.open("rb") as sql:
        subprocess.run([*base_command, "-v", f"guest_id={int(profile['guestId'])}"],
                       stdin=sql, check=True)
    print(f"Guest login: {username}. Hotel: River Park Hotel (BIS Demo).")


if __name__ == "__main__":
    try:
        seed()
    except (KeyError, URLError, subprocess.CalledProcessError) as error:
        raise SystemExit(f"Demo seed failed. Check the local backend, database and required environment: {error}")
