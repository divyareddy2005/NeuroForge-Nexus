package com.neuroforge;
import java.time.LocalDate;
import java.util.List;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.http.*;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.security.oauth2.jwt.Jwt;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.server.ResponseStatusException;
@RestController @RequestMapping("/api/workspaces/{workspaceId}/projects/{projectId}/tasks")
public class TaskController {
 private final TaskRepository tasks;private final ProjectRepository projects;private final SprintRepository sprints;private final MembershipRepository members;private final WorkspaceAccess access;
 public TaskController(TaskRepository t,ProjectRepository p,SprintRepository s,MembershipRepository m,WorkspaceAccess a){tasks=t;projects=p;sprints=s;members=m;access=a;}
 private Project project(Long w,Long p){
   Project item=projects.findById(p).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
   if(!w.equals(item.workspaceId)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
   return item;
 }
 public record NewTask(@NotBlank @Size(max=140) String title,@Size(max=80) String assignee,LocalDate dueDate,Task.Priority priority,Long sprintId){}
 public record EditTask(@NotBlank @Size(max=140) String title,@Size(max=80) String assignee,LocalDate dueDate,Task.Priority priority,Long sprintId){}
 public record SprintSelection(Long sprintId){}
 private Task ownedTask(Long w,Long p,Long id){
   Task t=tasks.findById(id).orElseThrow(()->new ResponseStatusException(HttpStatus.NOT_FOUND));
   if(!w.equals(t.workspaceId)||!p.equals(t.projectId)) throw new ResponseStatusException(HttpStatus.NOT_FOUND);
   return t;
 }
 private void validateSprint(Long workspaceId,Long projectId,Long sprintId){
   if(sprintId==null) return;
   Sprint s=sprints.findById(sprintId).orElseThrow(()->new ResponseStatusException(HttpStatus.BAD_REQUEST,"Sprint not found"));
   if(!workspaceId.equals(s.workspaceId)||!projectId.equals(s.projectId)) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Sprint belongs to another project");
 }
 private void validateAssignee(Long workspaceId,String assignee){
   if(assignee==null||assignee.isBlank()) return;
   boolean exists=members.findByWorkspaceId(workspaceId).stream().anyMatch(m->m.username.equals(assignee));
   if(!exists) throw new ResponseStatusException(HttpStatus.BAD_REQUEST,"Choose a team member from this workspace");
 }
 public record MoveTask(@NotNull Task.Stage stage){}
 @GetMapping public List<Task> list(@PathVariable Long workspaceId,@PathVariable Long projectId,@AuthenticationPrincipal Jwt jwt){
   access.membership(workspaceId,jwt);project(workspaceId,projectId);
   return tasks.findByWorkspaceIdAndProjectIdOrderByCreatedAtDesc(workspaceId,projectId);
 }
 @PostMapping @ResponseStatus(HttpStatus.CREATED)
 public Task create(@PathVariable Long workspaceId,@PathVariable Long projectId,@Valid @RequestBody NewTask req,@AuthenticationPrincipal Jwt jwt){
   access.require(workspaceId,jwt,Membership.Role.ADMIN,Membership.Role.PROJECT_MANAGER);
   project(workspaceId,projectId);
   validateSprint(workspaceId,projectId,req.sprintId());validateAssignee(workspaceId,req.assignee());
   Task task=new Task(workspaceId,projectId,req.title().trim(),req.assignee(),req.dueDate());
   task.priority=req.priority()==null?Task.Priority.MEDIUM:req.priority();
   task.sprintId=req.sprintId();
   return tasks.save(task);
 }
 @PatchMapping("/{taskId}/stage")
 public Task move(@PathVariable Long workspaceId,@PathVariable Long projectId,@PathVariable Long taskId,@Valid @RequestBody MoveTask req,@AuthenticationPrincipal Jwt jwt){
   access.require(workspaceId,jwt,Membership.Role.ADMIN,Membership.Role.PROJECT_MANAGER,Membership.Role.DEVELOPER,Membership.Role.TESTER);
   project(workspaceId,projectId);
   Task task=ownedTask(workspaceId,projectId,taskId);
   task.stage=req.stage();return tasks.save(task);
 }
 @PutMapping("/{taskId}")
 public Task edit(@PathVariable Long workspaceId,@PathVariable Long projectId,@PathVariable Long taskId,@Valid @RequestBody EditTask req,@AuthenticationPrincipal Jwt jwt){
  access.require(workspaceId,jwt,Membership.Role.ADMIN,Membership.Role.PROJECT_MANAGER);
  project(workspaceId,projectId);Task task=ownedTask(workspaceId,projectId,taskId);
  validateSprint(workspaceId,projectId,req.sprintId());validateAssignee(workspaceId,req.assignee());
  task.title=req.title().trim();task.assignee=req.assignee()==null?"":req.assignee();
  task.dueDate=req.dueDate();task.priority=req.priority()==null?Task.Priority.MEDIUM:req.priority();task.sprintId=req.sprintId();
  return tasks.save(task);
 }
 @PatchMapping("/{taskId}/sprint")
 public Task assignSprint(@PathVariable Long workspaceId,@PathVariable Long projectId,@PathVariable Long taskId,@RequestBody SprintSelection req,@AuthenticationPrincipal Jwt jwt){
  access.require(workspaceId,jwt,Membership.Role.ADMIN,Membership.Role.PROJECT_MANAGER);
  project(workspaceId,projectId);Task task=ownedTask(workspaceId,projectId,taskId);
  validateSprint(workspaceId,projectId,req.sprintId());task.sprintId=req.sprintId();return tasks.save(task);
 }
 @DeleteMapping("/{taskId}") @ResponseStatus(HttpStatus.NO_CONTENT)
 public void delete(@PathVariable Long workspaceId,@PathVariable Long projectId,@PathVariable Long taskId,@AuthenticationPrincipal Jwt jwt){
  access.require(workspaceId,jwt,Membership.Role.ADMIN,Membership.Role.PROJECT_MANAGER);
  project(workspaceId,projectId);tasks.delete(ownedTask(workspaceId,projectId,taskId));
 }
}
