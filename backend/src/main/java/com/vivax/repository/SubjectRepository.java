package com.vivax.repository;

import com.vivax.entity.Subject;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface SubjectRepository extends JpaRepository<Subject, Long> {
    List<Subject> findAllByOrderByCodeAsc();
    Optional<Subject> findByCode(String code);
}
