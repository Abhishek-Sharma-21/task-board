import type {
  AiProjectResult,
  AiStaticResponseMetadata,
  AiTaskResult,
} from '../types/ai.types';
import { AiTaskResultCard } from './AiTaskResultCard';
import { AiProjectResultCard } from './AiProjectResultCard';

export function AiStaticResultView({
  response,
}: {
  response: AiStaticResponseMetadata;
}) {
  if (response.promptType === 'SHOW_TASK_SUMMARY') {
    const summary = response.summary ?? {};
    const total = summary.total ?? response.total ?? 0;
    const stats = [
      { label: 'Total', value: total },
      { label: 'Completed', value: summary.completed ?? 0 },
      { label: 'Overdue', value: summary.overdue ?? 0 },
      { label: 'Due soon', value: summary.dueSoon ?? 0 },
    ];

    return (
      <div className="ai-results">
        <div className="ai-results-head">
          <span>Task summary</span>
          <span className="ai-results-count">{total}</span>
        </div>
        <div className="ai-summary-grid">
          {stats.map((stat) => (
            <div key={stat.label} className="ai-summary-card">
              <span className="ai-summary-label">{stat.label}</span>
              <span className="ai-summary-value">{stat.value}</span>
            </div>
          ))}
        </div>
      </div>
    );
  }

  const items = response.items ?? [];

  if (items.length === 0) return null;

  const count = response.total ?? items.length;

  if (response.promptType === 'SHOW_MY_PROJECTS') {
    const projects = items as unknown as AiProjectResult[];

    return (
      <div className="ai-results">
        <div className="ai-results-head">
          <span>Projects</span>
          <span className="ai-results-count">{count}</span>
        </div>
        <div className="ai-results-grid">
          {projects.map((project, index) => (
            <AiProjectResultCard
              key={project.projectId || `project-${index}`}
              project={project}
            />
          ))}
        </div>
      </div>
    );
  }

  const tasks = items as unknown as AiTaskResult[];
  const title =
    response.promptType === 'SHOW_TODAYS_TASKS' ? "Today's tasks" : 'Tasks';

  return (
    <div className="ai-results">
      <div className="ai-results-head">
        <span>{title}</span>
        <span className="ai-results-count">{count}</span>
      </div>
      <div className="ai-results-grid">
        {tasks.map((task, index) => (
          <AiTaskResultCard
            key={task.taskId || `task-${index}`}
            result={task}
          />
        ))}
      </div>
    </div>
  );
}
