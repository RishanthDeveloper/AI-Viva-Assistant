package com.vivax.repository;

import com.vivax.entity.Student;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface StudentRepository extends JpaRepository<Student, Long> {
    Optional<Student> findByProfileId(UUID userId);
    boolean existsByRegisterNumberIgnoreCaseAndProfileIdNot(String registerNumber, UUID userId);
    List<Student> findByProfileIdIn(List<UUID> userIds);
}
