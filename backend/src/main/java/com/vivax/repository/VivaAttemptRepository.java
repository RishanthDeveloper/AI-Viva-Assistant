package com.vivax.repository;

import com.vivax.entity.VivaAttempt;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.Optional;
import java.util.UUID;

public interface VivaAttemptRepository extends JpaRepository<VivaAttempt, Long> {

    @Query("SELECT a FROM VivaAttempt a JOIN FETCH a.viva v JOIN FETCH v.subject WHERE a.student.id = :studentId ORDER BY a.submittedAt DESC NULLS LAST, a.id DESC")
    List<VivaAttempt> findByStudentIdWithViva(@Param("studentId") UUID studentId);

    Optional<VivaAttempt> findByVivaIdAndStudentId(Long vivaId, UUID studentId);

    @Query("SELECT a FROM VivaAttempt a JOIN FETCH a.student WHERE a.viva.id = :vivaId ORDER BY a.submittedAt DESC NULLS LAST, a.id DESC")
    List<VivaAttempt> findByVivaIdWithStudent(@Param("vivaId") Long vivaId);

    @Query("SELECT a FROM VivaAttempt a JOIN FETCH a.viva v JOIN FETCH a.student WHERE v.teacher.id = :teacherId AND a.status IN ('SUBMITTED', 'AUTO_SUBMITTED') ORDER BY a.submittedAt DESC")
    List<VivaAttempt> findFinishedByTeacherId(@Param("teacherId") UUID teacherId);

    long countByVivaId(Long vivaId);

    @Query("SELECT a.viva.id, COUNT(a) FROM VivaAttempt a WHERE a.viva.teacher.id = :teacherId GROUP BY a.viva.id")
    List<Object[]> countAttemptsByVivaForTeacher(@Param("teacherId") UUID teacherId);
}
