package com.hotelbooking.admin.report;

import org.springframework.web.util.HtmlUtils;

import java.text.NumberFormat;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneId;
import java.time.format.DateTimeFormatter;
import java.time.format.FormatStyle;
import java.util.Currency;
import java.util.Locale;
import java.util.ResourceBundle;
import java.util.Set;

final class ReportLocale {
    private static final Set<String> STATES = Set.of("Status", "Booking status", "Type", "Cleaning status", "Price status");
    private static final Set<String> TIMESTAMPS = Set.of("Expected arrival", "Expected departure", "Created", "Processed");
    private static final Set<String> MONEY = Set.of("Price per night", "Amount", "Agreed total", "Completed refund amount");
    private final Locale locale;
    private final ResourceBundle labels;
    private final NumberFormat number;
    private final NumberFormat currency;
    private final DateTimeFormatter date;
    private final DateTimeFormatter dateTime;

    ReportLocale(String language, ZoneId zone) {
        boolean russian = Locale.forLanguageTag(language).getLanguage().equals("ru");
        locale = russian ? Locale.forLanguageTag("ru-RU") : Locale.US;
        labels = russian ? ResourceBundle.getBundle("report-labels", locale) : null;
        number = NumberFormat.getNumberInstance(locale);
        currency = NumberFormat.getCurrencyInstance(locale);
        currency.setCurrency(Currency.getInstance("USD"));
        date = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM).withLocale(locale);
        dateTime = DateTimeFormatter.ofLocalizedDateTime(FormatStyle.MEDIUM, FormatStyle.SHORT)
                .withLocale(locale).withZone(zone);
    }

    String language() {
        return locale.getLanguage();
    }

    String text(String label) {
        return labels != null && labels.containsKey(label) ? labels.getString(label) : label;
    }

    String formattedHtml(String field, Object value) {
        if (value == null) return "—";
        if (value instanceof Instant instant) return time(instant.toString(), dateTime.format(instant));
        if (value instanceof LocalDate day) return time(day.toString(), date.format(day));
        if (value instanceof Number amount) {
            return escape((MONEY.contains(field) ? currency : number).format(amount));
        }
        String raw = value.toString();
        if (TIMESTAMPS.contains(field)) return time(raw, dateTime.format(Instant.parse(raw)));
        return escape(STATES.contains(field) ? text(raw) : raw);
    }

    private static String time(String machine, String display) {
        return "<time datetime=\"" + escape(machine) + "\">" + escape(display) + "</time>";
    }

    private static String escape(String text) {
        return HtmlUtils.htmlEscape(text);
    }
}
