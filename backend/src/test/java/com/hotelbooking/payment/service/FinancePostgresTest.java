package com.hotelbooking.payment.service;

import com.hotelbooking.booking.service.BookingService;
import com.hotelbooking.payment.model.PaymentCreateRequest;
import com.hotelbooking.payment.model.PaymentMethod;
import com.hotelbooking.payment.model.PaymentState;
import com.hotelbooking.payment.model.PaymentStatusRequest;
import com.hotelbooking.refund.service.RefundPolicyService;
import com.hotelbooking.refund.service.RefundService;
import com.hotelbooking.refund.model.RefundState;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.condition.EnabledIfEnvironmentVariable;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.data.domain.PageRequest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.datasource.DriverManagerDataSource;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.springframework.web.server.ResponseStatusException;

import java.math.BigDecimal;
import java.util.List;
import java.util.UUID;
import java.util.concurrent.Callable;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

import static org.assertj.core.api.Assertions.assertThat;

@EnabledIfEnvironmentVariable(named = "WEEK14_TEST_JDBC_URL", matches = "jdbc:postgresql:.*")
@SpringBootTest(properties = {"spring.security.user.name=finance-it-admin", "spring.security.user.password=test-only"})
class FinancePostgresTest {
    @Autowired JdbcTemplate db;
    @Autowired BookingService bookings;
    @Autowired BookingFinanceService finance;
    @Autowired PaymentService payments;
    @Autowired RefundPolicyService refunds;
    @Autowired RefundService refundRecords;

    @DynamicPropertySource
    static void isolatedSchema(DynamicPropertyRegistry properties) {
        String schema = "finance_it_" + UUID.randomUUID().toString().replace("-", "");
        String url = System.getenv("WEEK14_TEST_JDBC_URL");
        String user = System.getenv().getOrDefault("POSTGRES_USER", "postgres");
        String password = System.getenv().getOrDefault("POSTGRES_PASSWORD", "");
        new JdbcTemplate(new DriverManagerDataSource(url, user, password)).execute("CREATE SCHEMA " + schema);
        properties.add("spring.datasource.url", () -> url + (url.contains("?") ? "&" : "?")
                + "currentSchema=" + schema + ",public");
        properties.add("spring.datasource.username", () -> user);
        properties.add("spring.datasource.password", () -> password);
        properties.add("spring.liquibase.default-schema", () -> schema);
    }

    @BeforeEach
    void confirmedBooking() {
        db.execute("""
                TRUNCATE payments, refunds, guests, guest_accounts, bookings, bookings_archive, booking_status_history,
                    rooms, hotels, keycards, reviews RESTART IDENTITY;
                INSERT INTO hotels (name, city) VALUES ('Finance fixture', 'Almaty');
                INSERT INTO rooms (hotel_id, room_number, room_type, cleaning_state, price_per_night)
                    VALUES (1, 101, 'SINGLE', 'CLEANED', 100);
                INSERT INTO guests (passport_num, first_name, last_name, phone_num)
                    VALUES ('FINTEST', 'Finance', 'Fixture', '7000000001');
                INSERT INTO bookings (guest_id, room_id, expected_arrival, expected_departure, state,
                    agreed_nightly_rate, priced_nights, agreed_total, pricing_source)
                    VALUES (1, 1, now() + interval '20 days', now() + interval '23 days', 'CONFIRMED',
                        100, 3, 300, 'TEST_FIXTURE');
                """);
    }

    @Test
    void sameOperationIsIdempotentButDistinctPaymentsCompeteForTheBalance() throws Exception {
        var request = payment(200);
        var ids = race(() -> payments.create(request).paymentId(), () -> payments.create(request).paymentId());
        assertThat(ids.getFirst()).isEqualTo(ids.getLast());
        long other = payments.create(payment(200)).paymentId();
        assertThat(other).isNotEqualTo(ids.getFirst());

        var outcomes = race(() -> status(() -> complete(ids.getFirst())), () -> status(() -> complete(other)));
        assertThat(outcomes).containsExactlyInAnyOrder(200, 409);
        var details = finance.forStaff(1L);
        assertThat(details.completedPayments()).isEqualByComparingTo("200.00");
        assertThat(details.balanceDue()).isEqualByComparingTo("100.00");
    }

    @Test
    void cancellationSerializesCompletionAndConcurrentRefundsUseTheCommittedPaidAmount() throws Exception {
        complete(payments.create(payment(100)).paymentId());
        long competingPayment = payments.create(payment(100)).paymentId();
        var cancellation = race(() -> status(() -> bookings.cancel(1L)),
                () -> status(() -> complete(competingPayment)));
        assertThat(cancellation.getFirst()).isEqualTo(200);
        assertThat(cancellation.getLast()).isIn(200, 409);
        BigDecimal paid = finance.forStaff(1L).completedPayments();
        assertThat(paid).isEqualByComparingTo(cancellation.getLast() == 200 ? "200.00" : "100.00");

        long latePayment = db.queryForObject("""
                INSERT INTO payments (booking_id, amount, payment_method) VALUES (1, 25, 'CARD') RETURNING payment_id
                """, Long.class);
        var outcomes = race(() -> status(() -> refunds.requestRefund(1L, "Recorded by test")),
                () -> status(() -> complete(latePayment)),
                () -> status(() -> refunds.requestRefund(1L, "Duplicate")));
        assertThat(outcomes.get(1)).isEqualTo(409);
        assertThat(List.of(outcomes.getFirst(), outcomes.getLast())).containsExactlyInAnyOrder(200, 409);
        var financeAfter = finance.forStaff(1L);
        assertThat(financeAfter.completedPayments()).isEqualByComparingTo(paid);
        assertThat(financeAfter.completedRefunds()).isEqualByComparingTo(paid);
        assertThat(financeAfter.refunds()).hasSize(1);
    }

    @Test
    void paymentAndRefundPagesAcceptMissingAndCombinedFilters() {
        long pending = payments.create(payment(100)).paymentId();
        long paid = payments.create(payment(100)).paymentId();
        complete(paid);
        var pageable = PageRequest.of(0, 10);
        assertThat(payments.findPage(null, null, pageable).getTotalElements()).isEqualTo(2);
        assertThat(payments.findPage(null, 1L, pageable).getTotalElements()).isEqualTo(2);
        assertThat(payments.findPage(PaymentState.PENDING, null, pageable).getContent().getFirst().paymentId())
                .isEqualTo(pending);
        assertThat(payments.findPage(PaymentState.COMPLETED, 1L, pageable).getContent().getFirst().paymentId())
                .isEqualTo(paid);

        bookings.cancel(1L);
        long refund = refunds.requestRefund(1L, null).refundId();
        assertThat(refundRecords.findPage(null, null, pageable).getTotalElements()).isEqualTo(1);
        assertThat(refundRecords.findPage(null, 1L, pageable).getTotalElements()).isEqualTo(1);
        assertThat(refundRecords.findPage(RefundState.COMPLETED, null, pageable).getContent().getFirst().refundId())
                .isEqualTo(refund);
        assertThat(refundRecords.findPage(RefundState.FAILED, 1L, pageable).getContent()).isEmpty();
    }

    private static PaymentCreateRequest payment(long amount) {
        return new PaymentCreateRequest(1L, BigDecimal.valueOf(amount), PaymentMethod.CASH, UUID.randomUUID());
    }

    private void complete(Long paymentId) {
        payments.changeState(paymentId, new PaymentStatusRequest(PaymentState.COMPLETED));
    }

    @SafeVarargs
    private static <T> List<T> race(Callable<T>... operations) throws Exception {
        var ready = new CountDownLatch(operations.length);
        var start = new CountDownLatch(1);
        try (var pool = Executors.newFixedThreadPool(operations.length)) {
            var futures = new java.util.ArrayList<java.util.concurrent.Future<T>>();
            for (var operation : operations) {
                futures.add(pool.submit(() -> {
                    ready.countDown();
                    if (!start.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Race workers did not start");
                    return operation.call();
                }));
            }
            if (!ready.await(10, TimeUnit.SECONDS)) throw new IllegalStateException("Race workers did not become ready");
            start.countDown();
            var outcomes = new java.util.ArrayList<T>();
            for (var future : futures) outcomes.add(future.get(15, TimeUnit.SECONDS));
            return outcomes;
        }
    }

    private static int status(Runnable operation) {
        try {
            operation.run();
            return 200;
        } catch (ResponseStatusException exception) {
            return exception.getStatusCode().value();
        }
    }
}
