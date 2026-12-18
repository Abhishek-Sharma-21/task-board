# 🚀 Task Board

> A real-time collaborative Kanban task management platform built for modern teams.

Task Board helps teams organize projects, manage tasks, collaborate in real time, and keep track of work across multiple projects and workspaces.

---

## ✨ Specifications & Features

### Workspaces & Projects
- **Multi-workspace support**: Manage multiple organizations and personal workspaces from one account
- **Project-based organization**: Group tasks within projects under each workspace
- **Workspace roles**: Owner, Admin, and Member roles with granular permissions
- **Member management**: Add, remove, and manage team members within workspaces and projects
- **Personal workspace**: Each user gets a dedicated personal workspace for individual tasks

### Kanban Task Management
- **Drag-and-drop boards**: Move tasks between workflow columns instantly
- **Customizable columns**: Define your own workflow stages (Todo, In Progress, Review, Done, etc.)
- **Task ordering**: Reorder tasks within columns by priority or sequence
- **Archive & restore**: Archive completed tasks and restore them when needed
- **Real-time board updates**: All board changes sync instantly across connected clients

### Member Invitations
- **Workspace invitations**: Invite members to organizations by email
- **Personal workspace invitations**: Invite collaborators to your personal workspace by email
- **Project-level invites**: Add members directly to specific projects
- **Invitation tracking**: Monitor invitation status and pending invites

### Multi-Assignee Tasks
- Assign multiple team members to a single task
- Checkbox-based member selection interface
- Project membership validation before assignment
- Stacked avatar display for assigned members

### Real-Time Collaboration
- **Socket.IO powered**: Instant updates across all connected clients
- **Task updates**: Real-time task creation, editing, and status changes
- **Comments**: Real-time task-specific discussions
- **Task chat**: Dedicated conversation threads per task
- **Notifications**: Real-time notifications for mentions, assignments, and updates

### Notifications
- Real-time in-app notifications
- Unread notification badges and counts
- Bulk mark-as-read actions
- Task assignment and workspace activity alerts
- Sound alerts for new notifications

### My Work - Personalized Task View
A personalized dashboard aggregating tasks across all accessible projects:
- **Today**: Tasks due today
- **Overdue**: Tasks past their due date
- **Upcoming**: Tasks scheduled for future dates
- **Waiting For**: Tasks pending on others
- **Blocked**: Tasks that cannot proceed
- **Completed**: Finished tasks

### Calendar View
- Calendar-based task visualization by due dates
- Project filtering to focus on specific work
- Priority filtering for critical tasks
- Due-date tracking across all workspaces

### Task Checklists
Break larger tasks into smaller actionable items:
- Checklist items with completion tracking
- Progress indicators showing completion percentage
- Subtask management within parent tasks

### Activity History
Complete audit trail of all important changes across:
- Workspace modifications
- Project changes
- Task creation and updates
- Member assignments and removals
- Status transitions
- Comments and discussions

### Themes
- Light and dark mode support
- Persistent theme preference
- Consistent UI styling across the application

---

## ⚡ How It Works

**Workspaces**: Users can create and switch between personal and organization workspaces. Each workspace is an isolated environment with its own projects, members, and settings.

**Projects**: Within each workspace, users create projects to group related tasks. Projects can have multiple boards and custom workflow columns.

**Tasks**: Tasks are the core unit of work. Each task belongs to a project and board column, can have multiple assignees, due dates, descriptions, checklists, and comments.

**Collaboration**: When a user creates, updates, or comments on a task, all connected clients receive real-time updates via WebSocket (Socket.IO). Notifications are sent to relevant members instantly.

**Mobile**: The React Native/Expo mobile app mirrors core functionality including workspace switching, project browsing, task management, member invitations, and notifications with push sound alerts.

---

## 🛠️ Tech Stack

| Layer | Technologies |
|-------|-------------|
| Frontend | React 18 · TypeScript · Vite · Tailwind CSS · Zustand · React Router · dnd-kit · Socket.IO Client |
| Backend | Node.js · Express · TypeScript · Prisma ORM · PostgreSQL · Socket.IO · JWT |
| Mobile | React Native · Expo |
| Database | PostgreSQL · Neon |
| Deployment | Vercel · Render · Neon |

---
