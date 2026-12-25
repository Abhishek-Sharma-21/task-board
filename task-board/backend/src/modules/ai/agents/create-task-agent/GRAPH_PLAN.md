# Create Task Agent Graph Plan

Planning document only. No executable code is included.

## Goal

Use the existing AI chat interface to collect task details, confirm them with the user, and create the task through the backend task service.

## Graph flow

1. Read the user's message and identify whether they want to create a task.
2. Extract any task details already provided.
3. Ask for missing required details, then resume the same conversation when the user replies.
4. Validate the collected values and check that the user can access the selected project.
5. Show a task summary and wait for explicit confirmation.
6. On confirmation, call the existing task service and return the result to the chat.
7. On edit or cancel, update or clear the pending task state without creating a task.

## Pending graph state

- Authenticated user ID and selected workspace/project ID
- Intent and conversation/thread ID
- Task title, description, priority, status, due date, and assignee
- Missing required fields and validation feedback
- Confirmation decision and final task-service result

## Safety rules

- Require a title and a valid project before confirmation.
- Treat description, priority, status, due date, and assignee as optional unless product rules require them.
- Recheck authorization on the backend when creating the task; do not trust IDs or permissions from the model.
- Do not write to the database until the user confirms the preview.
- Keep pending state scoped to the authenticated user and conversation.
- Use the existing task service so its validation and permission rules remain in force.
