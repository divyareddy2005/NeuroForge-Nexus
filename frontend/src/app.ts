import { ChangeDetectorRef, Component, OnInit, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { auth } from './auth';

type Workspace = { id: number; name: string; role: string };
type Member = { username: string; role: string };
type Project = { id: number; name: string; description: string; status: string; workspaceId: number };
type Stage = 'TODO' | 'IN_PROGRESS' | 'DONE';
type Priority = 'LOW' | 'MEDIUM' | 'HIGH';
type Sprint = { id: number; name: string; startDate: string; endDate: string; projectId: number };
type Task = { id: number; projectId: number; title: string; assignee: string; stage: Stage; dueDate: string | null; priority: Priority; sprintId: number | null };

const API = 'http://localhost:8081/api';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './app.html'
})
export class AppComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr = inject(ChangeDetectorRef);
  loggedIn = !!auth.authenticated;
  workspacePicker = '';
  workspaceView: 'list' | 'actions' = 'list';
  username = auth.tokenParsed?.['preferred_username'] || 'User';
  workspaces: Workspace[] = [];
  current: Workspace | null = null;
  projects: Project[] = [];
  members: Member[] = [];
  selectedProject: Project | null = null;
  tasks: Task[] = [];
  sprints: Sprint[] = [];
  taskPriority: Priority = 'MEDIUM';
  taskSprintId: number | null = null;
  sprintName = ''; sprintStart = ''; sprintEnd = '';
  editingSprintId: number | null = null;
  editingTaskId: number | null = null;
  showTaskForm = false;
  priorities: Priority[] = ['LOW','MEDIUM','HIGH'];
  activeTab: 'projects' | 'board' | 'list' | 'planning' | 'team' = 'projects';
  busy = false;
  error = '';
  notice = '';
  showProjectForm = false;
  companyName = '';
  joinCode = '';
  projectName = '';
  projectDescription = '';
  taskName = '';
  taskAssignee = '';
  taskDue = '';
  invitationRole = 'DEVELOPER';
  inviteCode = '';
  stages: Stage[] = ['TODO', 'IN_PROGRESS', 'DONE'];
  roles = ['ADMIN', 'PROJECT_MANAGER', 'DEVELOPER', 'TESTER', 'DEVOPS_ENGINEER'];

  get canManage() { return ['ADMIN', 'PROJECT_MANAGER'].includes(this.current?.role || ''); }
  get canInvite() { return this.current?.role === 'ADMIN'; }
  get canMoveTask() { return ['ADMIN','PROJECT_MANAGER','DEVELOPER','TESTER'].includes(this.current?.role || ''); }

  async ngOnInit() { if (this.loggedIn) await this.loadWorkspaces(); }

  // The datalist is a single searchable workspace selector.
  // Its ID suffix distinguishes different workspaces with the same name.
  workspaceLabel(w: Workspace): string { return `${w.name} (#${w.id})`; }
  selectWorkspaceByLabel(label: string) {
    const workspace = this.workspaces.find(w => this.workspaceLabel(w) === label.trim());
    if (workspace) void this.selectWorkspace(workspace);
  }

  signIn() { void auth.login({ redirectUri: window.location.origin + '/' }); }
  register() { void auth.register({ redirectUri: window.location.origin + '/' }); }
  goToWorkspaceChoice() {
    this.workspaceView = 'list';
    this.current = null; this.selectedProject = null;
    this.activeTab = 'projects'; this.projects = []; this.tasks = [];
    this.sprints = []; this.members = []; this.error = ''; this.notice = '';
    this.cdr.detectChanges();
  }

  goToWorkspaceActions() {
    this.goToWorkspaceChoice();
    this.workspaceView = 'actions';
    this.cdr.detectChanges();
  }


  private async request<T>(method: string, path: string, data?: unknown): Promise<T> {
    await auth.updateToken(30);
    if (!auth.token) throw new Error('Login expired. Please sign in again.');
    return firstValueFrom(this.http.request<T>(method, API + path, {
      body: data, headers: { Authorization: 'Bearer ' + auth.token }
    }));
  }

  private fail(err: unknown) {
    console.error(err);
    const e = err as { status?: number; error?: {detail?: string; message?: string} };
    this.error = e?.status === 403 ? 'You do not have permission for this action.' :
      e?.status === 409 ? 'You are already a member of this workspace.' :
      e?.status === 400 ? 'Please check your input or invitation code.' :
      e?.status === 0 ? 'Cannot reach Spring Boot. Check the backend terminal.' :
      (e?.error?.detail || 'Something went wrong. Check your connection and try again.');
  }

  async loadWorkspaces() {
    this.busy = true; this.error = '';
    try {
      this.workspaces = await this.request<Workspace[]>('GET','/workspaces');
      // Do not force existing users into one workspace. Show chooser on login.
      // After creating/joining a workspace, preserve that selected workspace.
      if (this.current) {
        const selected = this.workspaces.find(w => w.id === this.current?.id);
        if (selected) await this.selectWorkspace(selected);
        else this.goToWorkspaceChoice();
      } else { this.projects = []; this.members = []; this.workspaceView = this.workspaces.length ? 'list' : 'actions'; }
    } catch (err) { this.fail(err); }
    finally { this.busy = false; this.cdr.detectChanges(); }
  }

  async createWorkspace() {
    if (!this.companyName.trim()) return;
    this.busy = true; this.error = '';
    try {
      const created = await this.request<Workspace>('POST','/workspaces',{name: this.companyName.trim()});
      this.companyName = '';
      this.current = created;
      await this.loadWorkspaces();
      this.notice = 'Workspace created. You are its Admin.';
    } catch (err) { this.fail(err); }
    finally { this.busy = false; this.cdr.detectChanges(); }
  }

  async joinWorkspace() {
    if (!this.joinCode.trim()) return;
    this.busy = true; this.error = '';
    try {
      const joined = await this.request<Workspace>('POST','/workspaces/join',{code: this.joinCode.trim()});
      this.joinCode = '';
      this.current = joined;
      await this.loadWorkspaces();
      this.notice = 'You have joined the workspace.';
    } catch (err) { this.fail(err); }
    finally { this.busy = false; this.cdr.detectChanges(); }
  }

  async selectWorkspace(w: Workspace) {
    this.current = w; this.workspacePicker = this.workspaceLabel(w); this.workspaceView = 'list'; this.activeTab = 'projects'; this.selectedProject = null;
    this.tasks = []; this.sprints = []; this.projects = []; this.members = []; this.inviteCode = '';
    this.error = ''; this.notice = '';
    try {
      this.projects = await this.request<Project[]>('GET',`/workspaces/${w.id}/projects`);
      this.members = await this.request<Member[]>('GET',`/workspaces/${w.id}/members`);
    } catch(err) { this.fail(err); }
    finally { this.cdr.detectChanges(); }
  }

  async createProject() {
    if (!this.current || !this.projectName.trim() || !this.canManage) return;
    this.busy = true; this.error = ''; this.notice = '';
    try {
      await this.request<Project>('POST',`/workspaces/${this.current.id}/projects`,{
        name: this.projectName.trim(), description: this.projectDescription
      });
      this.projectName = ''; this.projectDescription = ''; this.showProjectForm = false;
      this.projects = await this.request<Project[]>('GET',`/workspaces/${this.current.id}/projects`);
      this.notice = 'Project saved successfully.';
    } catch(err) { this.fail(err); }
    finally { this.busy = false; this.cdr.detectChanges(); }
  }

  async openProject(project: Project, tab: 'board' | 'list' | 'planning' = 'board') {
    if (!this.current) return;
    this.selectedProject = project; this.activeTab = tab; this.error = '';
    try {
      const base = `/workspaces/${this.current.id}/projects/${project.id}`;
      this.tasks = await this.request<Task[]>('GET',`${base}/tasks`);
      this.sprints = await this.request<Sprint[]>('GET',`${base}/sprints`);
    } catch(err) { this.fail(err); }
    finally { this.cdr.detectChanges(); }
  }

  async createTask() {
    if (!this.current || !this.selectedProject || !this.taskName.trim() || !this.canManage) return;
    this.busy = true; this.error = '';
    try {
      const base = `/workspaces/${this.current.id}/projects/${this.selectedProject.id}/tasks`;
      const data = { title:this.taskName.trim(),assignee:this.taskAssignee,dueDate:this.taskDue || null,priority:this.taskPriority,sprintId:this.taskSprintId };
      if (this.editingTaskId !== null) await this.request<Task>('PUT',`${base}/${this.editingTaskId}`,data);
      else await this.request<Task>('POST',base,data);
      this.tasks = await this.request<Task[]>('GET',base);
      this.closeTaskForm();
      this.notice = 'Task saved.';
    } catch(err) { this.fail(err); }
    finally { this.busy = false; this.cdr.detectChanges(); }
  }

  resetTaskForm() { this.taskName='';this.taskAssignee='';this.taskDue='';this.taskPriority='MEDIUM';this.taskSprintId=null;this.editingTaskId=null; }
  openNewTask() {
  this.resetTaskForm();
  this.showTaskForm = true;
  this.activeTab = 'list';
}

closeTaskForm() {
  this.resetTaskForm();
  this.showTaskForm = false;
}

 startEditTask(t: Task) {
  if (!this.canManage) return;

  this.editingTaskId = t.id;
  this.taskName = t.title;
  this.taskAssignee = t.assignee;
  this.taskDue = t.dueDate || '';
  this.taskPriority = t.priority || 'MEDIUM';
  this.taskSprintId = t.sprintId;

  this.activeTab = 'list';
  this.showTaskForm = true;
  this.cdr.detectChanges();
}

  async deleteTask(t: Task) {
    if (!this.current || !this.selectedProject || !this.canManage) return;
    if (!confirm('Delete task "'+t.title+'"?')) return;
    this.error='';
    try {
      await this.request<void>('DELETE',`/workspaces/${this.current.id}/projects/${this.selectedProject.id}/tasks/${t.id}`);
      this.tasks=this.tasks.filter(x=>x.id!==t.id);
      if(this.editingTaskId===t.id) this.resetTaskForm();
      this.notice='Task deleted.';
    } catch(err) { this.fail(err); }
    finally { this.cdr.detectChanges(); }
  }

  
async createSprint() {
  if (!this.current || !this.selectedProject || !this.canManage) return;
  if (!this.sprintName.trim() || !this.sprintStart || !this.sprintEnd) return;

  if (this.sprintEnd < this.sprintStart) {
    this.error = 'End date cannot be before start date.';
    return;
  }

  this.busy = true;
  this.error = '';

  try {
    const base = `/workspaces/${this.current.id}/projects/${this.selectedProject.id}/sprints`;

    const data = {
      name: this.sprintName.trim(),
      startDate: this.sprintStart,
      endDate: this.sprintEnd
    };

    if (this.editingSprintId !== null) {
      await this.request<Sprint>(
        'PUT',
        `${base}/${this.editingSprintId}`,
        data
      );
      this.notice = 'Sprint updated successfully.';
    } else {
      await this.request<Sprint>('POST', base, data);
      this.notice = 'Sprint created successfully.';
    }

    this.sprints = await this.request<Sprint[]>('GET', base);
    this.cancelSprintEdit();

  } catch (err) {
    this.fail(err);
  } finally {
    this.busy = false;
    this.cdr.detectChanges();
  }
}

startEditSprint(sprint: Sprint) {
  if (!this.canManage) return;

  this.editingSprintId = sprint.id;
  this.sprintName = sprint.name;
  this.sprintStart = sprint.startDate;
  this.sprintEnd = sprint.endDate;

  this.activeTab = 'planning';
  this.cdr.detectChanges();
}

cancelSprintEdit() {
  this.editingSprintId = null;
  this.sprintName = '';
  this.sprintStart = '';
  this.sprintEnd = '';
}

async deleteSprint(sprint: Sprint) {
  if (!this.current || !this.selectedProject || !this.canManage) return;

  if (!confirm(
    `Delete "${sprint.name}"? Its tasks will move to the Backlog.`
  )) return;

  this.busy = true;
  this.error = '';

  try {
    const base = `/workspaces/${this.current.id}/projects/${this.selectedProject.id}`;

    await this.request<void>(
      'DELETE',
      `${base}/sprints/${sprint.id}`
    );

    this.sprints = await this.request<Sprint[]>('GET', `${base}/sprints`);
    this.tasks = await this.request<Task[]>('GET', `${base}/tasks`);

    if (this.editingSprintId === sprint.id) {
      this.cancelSprintEdit();
    }

    // Clear the task form's sprint choice if it was deleted
    if (this.taskSprintId === sprint.id) {
      this.taskSprintId = null;
    }

    this.notice = 'Sprint deleted. Its tasks are now in the Backlog.';

  } catch (err) {
    this.fail(err);
  } finally {
    this.busy = false;
    this.cdr.detectChanges();
  }
}


  async setTaskSprint(t:Task, sprintId:number|null) {
    if (!this.current || !this.selectedProject || !this.canManage) return;
    this.error='';
    try {
      const base=`/workspaces/${this.current.id}/projects/${this.selectedProject.id}/tasks`;
      const updated=await this.request<Task>('PATCH',`${base}/${t.id}/sprint`,{sprintId});
      this.tasks=this.tasks.map(x=>x.id===t.id?updated:x);
    } catch(err) { this.fail(err); }
    finally { this.cdr.detectChanges(); }
  }

  sprintNameFor(id:number|null) { return this.sprints.find(s=>s.id===id)?.name || 'Backlog'; }
  sprintTasks(id:number) { return this.tasks.filter(t=>t.sprintId===id); }
  get completedCount() { return this.tasks.filter(t=>t.stage==='DONE').length; }
  get completionPercent() { return this.tasks.length?Math.round(this.completedCount*100/this.tasks.length):0; }

  async moveTask(t: Task, stage: Stage) {
    if (!this.current || !this.selectedProject || !this.canMoveTask) return;
    this.error = '';
    try {
      const base = `/workspaces/${this.current.id}/projects/${this.selectedProject.id}/tasks`;
      const updated = await this.request<Task>('PATCH',`${base}/${t.id}/stage`,{stage});
      this.tasks = this.tasks.map(item => item.id === updated.id ? updated : item);
    } catch(err) { this.fail(err); }
    finally { this.cdr.detectChanges(); }
  }

  stageTasks(stage: Stage) { return this.tasks.filter(t=>t.stage===stage); }
  stageName(stage: Stage) { return ({TODO:'To Do',IN_PROGRESS:'In Progress',DONE:'Done'})[stage]; }
  dueTasks() { return this.tasks.filter(t=>!!t.dueDate).sort((a,b)=>(a.dueDate||'').localeCompare(b.dueDate||'')); }

  async createInvite() {
    if (!this.current || !this.canInvite) return;
    this.busy = true; this.error = '';
    try {
      const res = await this.request<{code:string}>('POST',`/workspaces/${this.current.id}/invites`,{role:this.invitationRole});
      this.inviteCode = res.code;
      this.notice = 'Invitation created. Share this code privately; it expires in 24 hours and works once.';
    } catch(err) { this.fail(err); }
    finally { this.busy = false; this.cdr.detectChanges(); }
  }
  logout() { void auth.logout({redirectUri: window.location.origin + '/'}); }
}
