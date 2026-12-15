package com.vivax.repository;

import com.vivax.entity.VivaQuestion;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.util.List;

public interface VivaQuestionRepository extends JpaRepository<VivaQuestion, Long> {

    @Query("SELECT vq FROM VivaQuestion vq JOIN FETCH vq.question q JOIN FETCH q.subject WHERE vq.viva.id = :vivaId ORDER BY vq.questionOrder ASC, vq.id ASC")
    List<VivaQuestion> findByVivaIdOrderByOrder(@Param("vivaId") Long vivaId);

    void deleteByVivaId(Long vivaId);

    boolean existsByQuestionId(Long questionId);

    @Query("SELECT COUNT(vq) > 0 FROM VivaQuestion vq WHERE vq.question.id = :questionId AND (vq.viva.status = 'PUBLISHED' OR EXISTS (SELECT 1 FROM VivaAttempt va WHERE va.viva.id = vq.viva.id))")
    boolean isQuestionUsedInPublishedOrAttemptedViva(@Param("questionId") Long questionId);
}
