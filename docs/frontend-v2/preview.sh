#!/usr/bin/env bash
set -euo pipefail

repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd -P)"
state="${HOTEL_V2_STATE_DIR:-${TMPDIR:-/tmp}/hotel-booking-frontend-v2-${UID}}"
database_container=hotel-booking-frontend-v2-db
frontend_container=hotel-booking-frontend-v2-web
database_volume=hotel-booking-frontend-v2-data
ownership_label=com.hotelbooking.frontend-v2
jar="$repo/backend/target/Hotel-Booking-System-0.0.1-SNAPSHOT.jar"

umask 077
mkdir -p "$state"
state="$(cd "$state" && pwd -P)"
env_file="$state/demo.env"

ensure_env() {
    if [[ -e "$env_file" ]]; then
        return
    fi
    cat > "$env_file" <<ENV
export POSTGRES_DB=hotel_final_demo
export POSTGRES_USER=hotel_v2
export POSTGRES_PASSWORD=$(openssl rand -hex 20)
export HOTEL_POSTGRES_PORT=55427
export HOTEL_REPORTING_ZONE=Asia/Almaty
export HOTEL_AUTH_USERNAME=v2-demo-admin
export HOTEL_AUTH_PASSWORD=A$(openssl rand -hex 12)1
export HOTEL_RECEPTIONIST_USERNAME=v2-demo-reception
export HOTEL_RECEPTIONIST_PASSWORD=R$(openssl rand -hex 12)1
export HOTEL_HOUSEKEEPING_USERNAME=v2-demo-housekeeping
export HOTEL_HOUSEKEEPING_PASSWORD=H$(openssl rand -hex 12)1
export HOTEL_GUEST_USERNAME=v2-demo-readonly-guest
export HOTEL_GUEST_PASSWORD=G$(openssl rand -hex 12)1
export HOTEL_DEMO_GUEST_USERNAME=v2-demo-guest
export HOTEL_DEMO_GUEST_PASSWORD=G$(openssl rand -hex 12)1
export HOTEL_DEMO_DB_CONTAINER=$database_container
export HOTEL_DEMO_API=http://127.0.0.1:8081/api
export HOTEL_DEMO_FRONTEND=http://127.0.0.1:3001
export HOTEL_FRONTEND_ORIGINS=http://127.0.0.1:3001,http://localhost:3001
export SERVER_ADDRESS=127.0.0.1
export SERVER_PORT=8081
export SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE=4
export SPRING_JPA_SHOW_SQL=false
ENV
}

owns_container() {
    [[ "$(docker inspect --format "{{ index .Config.Labels \"$ownership_label\" }}" "$1")" == "$repo" ]]
}

start_container() {
    local name="$1"
    shift
    if docker container inspect "$name" >/dev/null 2>&1; then
        if ! owns_container "$name"; then
            printf 'Container %s is not owned by this V2 worktree.\n' "$name" >&2
            exit 1
        fi
        docker start "$name" >/dev/null
    else
        docker run -d --name "$name" --label "$ownership_label=$repo" "$@" >/dev/null
    fi
}

publish_frontend() {
    start_container "$frontend_container" -p "127.0.0.1:3001:80" nginx:alpine
    local storage="/var/lib/hotel-preview"
    local snapshot
    docker exec "$frontend_container" mkdir -p "$storage"
    snapshot="$(docker exec "$frontend_container" mktemp -d "$storage/build.XXXXXX")"
    tar -C "$repo/frontend" --exclude='./node_modules' --exclude='./test-results' --exclude='./tests' -cf - . |
        docker exec -i "$frontend_container" tar -xf - -C "$snapshot"
    docker exec "$frontend_container" chmod 755 "$snapshot"
    docker exec "$frontend_container" ln -s "$snapshot" "$snapshot.link"
    docker exec "$frontend_container" mv -Tf "$snapshot.link" "$storage/current"
    docker cp "$repo/docs/frontend-v2/preview-nginx.conf" "$frontend_container:/etc/nginx/conf.d/default.conf"
    docker exec "$frontend_container" nginx -t
    docker exec "$frontend_container" nginx -s reload
}

preview_pid() {
    local pid command
    [[ -r "$state/api.pid" ]] || return 1
    read -r pid < "$state/api.pid"
    command="$(ps -p "$pid" -o command=)" || return 1
    [[ "$command" == *"-Dhotel.preview.v2=$state"* ]] || return 1
    printf '%s\n' "$pid"
}

case "${1:-start}" in
    start)
        ensure_env
        source "$env_file"
        if preview_pid >/dev/null; then
            printf 'The V2 API is already running. Credentials are stored in %s.\n' "$env_file"
            exit 0
        fi
        start_container "$database_container" -p "127.0.0.1:$HOTEL_POSTGRES_PORT:5432" \
            --mount "source=$database_volume,target=/var/lib/postgresql/data" \
            -e POSTGRES_DB -e POSTGRES_USER -e POSTGRES_PASSWORD postgres:17
        publish_frontend
        for attempt in {1..30}; do
            if docker exec "$database_container" pg_isready -U "$POSTGRES_USER" -d "$POSTGRES_DB" >/dev/null; then
                break
            fi
            if [[ "$attempt" == 30 ]]; then
                printf 'The V2 PostgreSQL container did not become ready.\n' >&2
                exit 1
            fi
            sleep 1
        done
        (cd "$repo/backend" && ./mvnw -q -DskipTests package)
        runtime_jar="$state/api.jar"
        cp "$jar" "$runtime_jar"
        printf 'V2 API http://127.0.0.1:8081 and web http://127.0.0.1:3001\n'
        printf 'Credentials are stored in %s. Seed the V2 demo from another terminal.\n' "$env_file"
        printf '%s\n' "$$" > "$state/api.pid"
        exec java "-Dhotel.preview.v2=$state" -jar "$runtime_jar"
        ;;
    refresh-web)
        publish_frontend
        ;;
    seed)
        source "$env_file"
        exec python3 "$repo/docs/final/seed-demo.py"
        ;;
    env)
        ensure_env
        printf '%s\n' "$env_file"
        ;;
    stop)
        if pid="$(preview_pid)"; then kill "$pid"; fi
        for name in "$frontend_container" "$database_container"; do
            if docker container inspect "$name" >/dev/null 2>&1 && owns_container "$name"; then
                docker stop "$name" >/dev/null
            fi
        done
        printf 'V2 stopped. The V2 PostgreSQL volume and demo credentials were preserved.\n'
        ;;
    *)
        printf 'Usage: %s {start|refresh-web|seed|env|stop}\n' "$0" >&2
        exit 2
        ;;
esac
