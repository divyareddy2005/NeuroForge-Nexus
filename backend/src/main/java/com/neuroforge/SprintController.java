
package com.neuroforge;

import java.time.LocalDate;
import java.util.List;

import jakarta.transaction.Transactional;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;

import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;

@RestController
@RequestMapping("/api/workspaces/{workspaceId}/projects/{projectId}/sprints")
public class SprintController {

    private final SprintRepository sprints;
    private final TaskRepository tasks;
    private final ProjectRepository projects;
    private final WorkspaceAccess access;

    public SprintController(
        SprintRepository sprints,
        TaskRepository tasks,
        ProjectRepository projects,
        WorkspaceAccess access
    ) {
        this.sprints = sprints;
        this.tasks = tasks;
        this.projects = projects;
        this.access = access;
    }

    private void checkProject(Long workspaceId, Long projectId) {
        Project project = projects.findById(projectId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));

        if (!workspaceId.equals(project.workspaceId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
    }

    private Sprint findSprint(Long workspaceId, Long projectId, Long sprintId) {
        Sprint sprint = sprints.findById(sprintId)
            .orElseThrow(() -> new ResponseStatusException(HttpStatus.NOT_FOUND));

        if (!workspaceId.equals(sprint.workspaceId)
                || !projectId.equals(sprint.projectId)) {
            throw new ResponseStatusException(HttpStatus.NOT_FOUND);
        }
        return sprint;
    }

    public record NewSprint(
        @NotBlank @Size(max = 100) String name,
        @NotNull LocalDate startDate,
        @NotNull LocalDate endDate
    ) {}

    private void checkDates(NewSprint request) {
        if (request.endDate().isBefore(request.startDate())) {
            throw new ResponseStatusException(
                HttpStatus.BAD_REQUEST,
                "End date must not be before start date"
            );
        }
    }

    @GetMapping
    public List<Sprint> list(
        @PathVariable Long workspaceId,
        @PathVariable Long projectId,
        @AuthenticationPrincipal Jwt jwt
    ) {
        access.membership(workspaceId, jwt);
        checkProject(workspaceId, projectId);

        return sprints.findByWorkspaceIdAndProjectIdOrderByStartDateDesc(
            workspaceId, projectId
        );
    }

    @PostMapping
    @ResponseStatus(HttpStatus.CREATED)
    public Sprint create(
        @PathVariable Long workspaceId,
        @PathVariable Long projectId,
        @Valid @RequestBody NewSprint request,
        @AuthenticationPrincipal Jwt jwt
    ) {
        access.require(workspaceId, jwt,
            Membership.Role.ADMIN,
            Membership.Role.PROJECT_MANAGER);

        checkProject(workspaceId, projectId);
        checkDates(request);

        return sprints.save(new Sprint(
            workspaceId, projectId, request.name().trim(),
            request.startDate(), request.endDate()
        ));
    }

    // Update an existing sprint
    @PutMapping("/{sprintId}")
    public Sprint edit(
        @PathVariable Long workspaceId,
        @PathVariable Long projectId,
        @PathVariable Long sprintId,
        @Valid @RequestBody NewSprint request,
        @AuthenticationPrincipal Jwt jwt
    ) {
        access.require(workspaceId, jwt,
            Membership.Role.ADMIN,
            Membership.Role.PROJECT_MANAGER);

        checkProject(workspaceId, projectId);
        checkDates(request);

        Sprint sprint = findSprint(workspaceId, projectId, sprintId);
        sprint.name = request.name().trim();
        sprint.startDate = request.startDate();
        sprint.endDate = request.endDate();

        return sprints.save(sprint);
    }

    // Delete sprint but keep its tasks
    @Transactional
    @DeleteMapping("/{sprintId}")
    @ResponseStatus(HttpStatus.NO_CONTENT)
    public void delete(
        @PathVariable Long workspaceId,
        @PathVariable Long projectId,
        @PathVariable Long sprintId,
        @AuthenticationPrincipal Jwt jwt
    ) {
        access.require(workspaceId, jwt,
            Membership.Role.ADMIN,
            Membership.Role.PROJECT_MANAGER);

        checkProject(workspaceId, projectId);
        Sprint sprint = findSprint(workspaceId, projectId, sprintId);

        // Return tasks assigned to this sprint to the Backlog
        List<Task> projectTasks =
            tasks.findByWorkspaceIdAndProjectIdOrderByCreatedAtDesc(
                workspaceId, projectId
            );

        List<Task> assignedTasks = projectTasks.stream()
            .filter(t -> sprintId.equals(t.sprintId))
            .toList();

        for (Task task : assignedTasks) {
            task.sprintId = null;
        }

        tasks.saveAll(assignedTasks);
        sprints.delete(sprint);
    }
}
