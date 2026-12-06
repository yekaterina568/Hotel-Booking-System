# Frontend V2

V2 использует тёплый фон `#F7F5F0`, графитовый текст `#20272D`, глубокий зелёный `#1F5C50` и песочный акцент `#C7A36A`. Гостевые заголовки набраны Lora, интерфейс и таблицы Manrope. Гостевой сайт использует свободную компоновку с шириной до 1280 px. Рабочие панели используют компактные строки, табличные цифры и постоянную навигацию.

## Маршруты и данные

| V1 | V2 | Данные | Проверка |
|---|---|---|---|
| Служебная форма на главной | Главная, каталог и отдельная страница отеля | `GET /api/public/hotels`, опубликованные отзывы и доступность | Анонимный вход, поиск, фильтры, даты в URL, Back/Forward |
| Поиск номера внутри гостевого кабинета | Выбор номера в отеле и отдельное оформление | `GET /api/public/hotels/{id}/availability`, `POST /api/me/bookings` | Возврат после входа, повторная отправка, подтверждённый номер и сумма |
| Один длинный гостевой экран и модальное окно | Обзор, список поездок, отдельные детали, профиль, пароль и отзывы | Существующие `/api/me` и финансовая сводка брони | Прямые ссылки, переключение языка, отмена и модерация |
| Разрозненные панели сотрудников | Общая навигация Admin, Reception, Payments, Housekeeping и Front Desk | Существующие API сотрудников | Календарь, управление бронированиями, платежи, уборка, отчёты и ограничения ролей |

HTML-страницы используют обычные ссылки, параметры `hotelId`, `roomId`, `from`, `to`, `section` и `bookingId` сохраняют контекст. Модель пользовательских ролей следует `/api/auth/me`. Переход после гостевого входа разрешён только на локальные `checkout.html` и `guest.html`. Данные с формы остаются на месте при смене языка. Отдельные модули регистрируют переводы через общий `hotelI18n`.

Публичная выдача использует тип, тариф и доступность номера. Описание, адрес, рейтинг и отзывы показываются при наличии данных. Тариф до создания бронирования служит оценкой. Подтверждение использует сумму, возвращённую сервером. Указанный клиентом ключ операции позволяет повторить запрос без второй брони. В расчётах используются USD и календарь отеля.

## Материалы

- Локальный `frontend/assets/hotel-editorial.webp` создан встроенным ImageGen для V2. Это иллюстрация нейтрального гостиничного интерьера. Она не привязана к отелю, комнате или тарифу. Карточки без фотографии используют визуальный вариант на CSS.
- Шрифты Manrope и Lora загружаются из локальных файлов WOFF2 с латиницей и кириллицей. Источники `@fontsource-variable/manrope@5.3.2` и `@fontsource-variable/lora@5.3.1`. Лицензии SIL Open Font License находятся рядом со шрифтами в `frontend/assets/fonts`.

Запрос для ImageGen

> Use case: photorealistic-natural. Asset type: hero photograph on a warm, contemporary hotel reservation site. Create a generic editorial image of a welcoming, contemporary boutique hotel lounge. Landscape 3:2 composition. Quiet terracotta and muted golden soft furnishings, light warm limestone, dark oak trim, a restrained deep olive green accent, a tall broad arch framing a lush courtyard and daylight. Show authentic textures with soft shadows, architectural photography from waist height, premium travel magazine art direction, elegant but believable and lived in. Strong geometry, foreground sofa and center-right courtyard, room for a tighter central crop. No people, lettering, signage, branding, logo, or watermark. No attempt to depict a named property or a bookable room.
