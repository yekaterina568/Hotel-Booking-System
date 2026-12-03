package com.hotelbooking.account.db;

import org.springframework.data.jpa.repository.JpaRepository;

import java.util.Optional;

public interface GuestAccountRepository extends JpaRepository<GuestAccountEntity, Long> {

    Optional<GuestAccountEntity> findByUsernameIgnoreCase(String username);

    boolean existsByUsernameIgnoreCase(String username);

    boolean existsByGuest_GuestId(Long guestId);
}
