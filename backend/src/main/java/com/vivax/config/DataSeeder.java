package com.vivax.config;

import com.vivax.entity.Subject;
import com.vivax.repository.SubjectRepository;
import org.springframework.boot.CommandLineRunner;
import org.springframework.context.annotation.Profile;
import org.springframework.stereotype.Component;

import java.util.List;

/**
 * Seeds reference subjects only in the dev profile.
 * Never creates auth users or passwords.
 */
@Component
@Profile("dev")
public class DataSeeder implements CommandLineRunner {

    private final SubjectRepository subjectRepository;

    public DataSeeder(SubjectRepository subjectRepository) {
        this.subjectRepository = subjectRepository;
    }

    @Override
    public void run(String... args) {
        if (subjectRepository.count() == 0) {
            Subject s1 = new Subject();
            s1.setName("Data Visualization");
            s1.setCode("CBB1403");

            Subject s2 = new Subject();
            s2.setName("UDSA");
            s2.setCode("CBB1401");

            Subject s3 = new Subject();
            s3.setName("Database Management Systems");
            s3.setCode("CBB1402");

            Subject s4 = new Subject();
            s4.setName("Operating Systems");
            s4.setCode("CBB1404");

            subjectRepository.saveAll(List.of(s1, s2, s3, s4));
        }
    }
}
