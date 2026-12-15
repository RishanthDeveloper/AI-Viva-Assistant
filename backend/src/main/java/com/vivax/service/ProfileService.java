package com.vivax.service;

import com.vivax.dto.ProfileResponse;
import com.vivax.dto.UpdateProfileRequest;
import com.vivax.entity.Profile;
import com.vivax.entity.Role;
import com.vivax.entity.Student;
import com.vivax.entity.Teacher;
import com.vivax.exception.ConflictException;
import com.vivax.repository.ProfileRepository;
import com.vivax.repository.StudentRepository;
import com.vivax.repository.TeacherRepository;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.util.StringUtils;

import java.util.UUID;

@Service
public class ProfileService {

    private final ProfileRepository profileRepository;
    private final StudentRepository studentRepository;
    private final TeacherRepository teacherRepository;

    public ProfileService(ProfileRepository profileRepository,
                          StudentRepository studentRepository,
                          TeacherRepository teacherRepository) {
        this.profileRepository = profileRepository;
        this.studentRepository = studentRepository;
        this.teacherRepository = teacherRepository;
    }

    @Transactional(readOnly = true)
    public ProfileResponse getProfile(Profile profile) {
        ProfileResponse.StudentDetails studentDetails = null;
        ProfileResponse.TeacherDetails teacherDetails = null;

        if (profile.getRole() == Role.STUDENT) {
            studentDetails = studentRepository.findByProfileId(profile.getId())
                    .map(s -> new ProfileResponse.StudentDetails(s.getRegisterNumber(), s.getDepartment(), s.getYear()))
                    .orElse(new ProfileResponse.StudentDetails(null, null, null));
        } else if (profile.getRole() == Role.TEACHER) {
            teacherDetails = teacherRepository.findByProfileId(profile.getId())
                    .map(t -> new ProfileResponse.TeacherDetails(t.getDepartment(), t.getDesignation()))
                    .orElse(new ProfileResponse.TeacherDetails(null, null));
        }

        return new ProfileResponse(
                profile.getId(),
                profile.getFullName(),
                profile.getEmail(),
                profile.getRole().name(),
                profile.getPhone(),
                profile.getCreatedAt(),
                studentDetails,
                teacherDetails
        );
    }

    @Transactional
    public ProfileResponse updateProfile(Profile profile, UpdateProfileRequest request) {
        profile.setFullName(request.getFullName().trim());
        profile.setPhone(trimToNull(request.getPhone()));
        profileRepository.save(profile);

        UUID userId = profile.getId();
        if (profile.getRole() == Role.STUDENT) {
            String regNum = trimToNull(request.getRegisterNumber());
            if (regNum != null && studentRepository.existsByRegisterNumberIgnoreCaseAndProfileIdNot(regNum, userId)) {
                throw new ConflictException("Register number is already in use by another student");
            }
            Student student = studentRepository.findByProfileId(userId).orElseGet(() -> {
                Student s = new Student();
                s.setProfile(profile);
                return s;
            });
            student.setRegisterNumber(regNum);
            student.setDepartment(trimToNull(request.getDepartment()));
            student.setYear(trimToNull(request.getYear()));
            studentRepository.save(student);
        } else if (profile.getRole() == Role.TEACHER) {
            Teacher teacher = teacherRepository.findByProfileId(userId).orElseGet(() -> {
                Teacher t = new Teacher();
                t.setProfile(profile);
                return t;
            });
            teacher.setDepartment(trimToNull(request.getDepartment()));
            teacher.setDesignation(trimToNull(request.getDesignation()));
            teacherRepository.save(teacher);
        }

        return getProfile(profile);
    }

    private static String trimToNull(String value) {
        return StringUtils.hasText(value) ? value.trim() : null;
    }
}
