import {FileText} from 'lucide-react';
import {budgetBands, timelineBands, requestTypes} from '@/lib/project-brief';

export type Brief = {
  description: string;
  budgetBand: string;
  timelineBand: string;
  requestType?: string;
  mine: boolean;
};

function display(labels: Record<string, string>, value: string) {
  return labels[value] ?? value.replaceAll('_', ' ');
}

export default function ChatBrief({brief, expanded}: {brief: Brief; expanded: boolean}) {
  return <details className="gl-brief" open={expanded}>
    <summary><FileText size={16} aria-hidden="true"/>
      {brief.mine ? 'Your project request' : 'Project request'}
    </summary>
    {brief.requestType && <strong>{display(requestTypes, brief.requestType)}</strong>}
    <div className="gl-body">{brief.description}</div>
    <div className="gl-terms">
      <span>{display(budgetBands, brief.budgetBand)}</span>
      <span>{display(timelineBands, brief.timelineBand)}</span>
    </div>
  </details>;
}
