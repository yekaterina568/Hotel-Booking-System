# Diagrams

Diagrams for the end-term group report. Each one has an SVG source and a PNG export.

| Diagram | Files | Shows |
|---|---|---|
| Use-case | `use-case.svg`, `use-case.png` | Actors (guest, receptionist, administrator, housekeeping) and their use cases |
| ER | `er-diagram.svg`, `er-diagram.png` | Database tables from the Liquibase migrations, with primary and foreign keys |
| Architecture | `architecture.svg`, `architecture.png` | Frontend, Spring Boot backend and PostgreSQL, and how they connect |

To export a PNG again, open the SVG in Chrome and take a screenshot, or run Chrome headless:

```sh
chrome --headless=new --hide-scrollbars --force-device-scale-factor=1.5 \
  --window-size=1400,900 --screenshot=use-case.png use-case.svg
```

The architecture diagram uses `--window-size=1400,620`.
