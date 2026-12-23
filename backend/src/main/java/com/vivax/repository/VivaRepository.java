package com.vivax.repository;

import com.vivax.entity.Viva;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface VivaRepository extends JpaRepository<Viva, Long> {

    @Query("SELECT v FROM Viva v JOIN FETCH v.subject JOIN FETCH v.teacher WHERE v.status = :status ORDER BY v.startTime ASC NULLS LAST, v.id DESC")
    List<Viva> findByStatusWithDetails(@Param("status") String status);

    @Query("SELECT v FROM Viva v JOIN FETCH v.subject WHERE v.teacher.id = :teacherId ORDER BY v.createdAt DESC")
    List<Viva> findByTeacherIdWithSubject(@Param("teacherId") UUID teacherId);

    long countByStatus(String status);

    boolean existsBySubjectId(Long subjectId);
}
