package com.vivax.repository;

import com.vivax.entity.Question;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;
import java.util.UUID;

public interface QuestionRepository extends JpaRepository<Question, Long> {

    @Query("SELECT q FROM Question q JOIN FETCH q.subject WHERE q.createdBy.id = :teacherId ORDER BY q.id DESC")
    List<Question> findByCreatedByIdWithSubject(@Param("teacherId") UUID teacherId);

    @Query("SELECT q FROM Question q JOIN FETCH q.subject WHERE q.createdBy.id = :teacherId AND q.subject.id = :subjectId ORDER BY q.id DESC")
    List<Question> findByCreatedByIdAndSubjectIdWithSubject(@Param("teacherId") UUID teacherId,
                                                            @Param("subjectId") Long subjectId);

    List<Question> findByIdInAndCreatedById(List<Long> ids, UUID teacherId);

    boolean existsBySubjectId(Long subjectId);
}
