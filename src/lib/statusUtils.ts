import type { ApplicationStatus } from '../types';

/**
 * Workflow statuses from which the Training Attendance Application Form can be
 * downloaded: from the moment the department starts the training (Training In
 * Progress, shown here as "Training Starts") onwards. The Coordinator backend
 * builds the PDF from the training on every download, so trainings started
 * before this rule get it too.
 */
export const ATTENDANCE_FORM_AVAILABLE_STATUSES = [
  'Training Starts',
  'Training In Progress',
  'Training Completed',
  'Internship Starts',
  'Internship Active',
  'Internship In Progress',
  'Internship Running',
  'Ready To Join',
  'Joined',
  'Internship Completed',
  'Final Completion',
] as const;

/**
 * Checks whether an application has reached the training phase (on or after
 * "Training Starts") where the Attendance Form becomes downloadable.
 *
 * Normalizes input status (trimmed, lowercase, pattern matching) so future status
 * naming variations cannot break download availability.
 */
export function isAttendanceFormAvailable(status?: string | ApplicationStatus | null): boolean {
  if (!status) return false;
  const s = String(status).trim().toLowerCase();

  // The training has started (Training In Progress) or is done.
  if (s === 'training starts' || s === 'training in progress' || s === 'training completed') {
    return true;
  }

  // Everything else before Ready To Join (selected, training assigned but not
  // started, …) and every rejection stays without the form.
  if (
    s.includes('training') ||
    s.includes('returned to tec') ||
    s.includes('assigned to') ||
    s.includes('interview') ||
    s.includes('under review') ||
    s.includes('applied') ||
    s.includes('pending') ||
    s.includes('shortlisted') ||
    s.includes('rejected')
  ) {
    return false;
  }

  return (
    s.includes('internship start') ||
    s.includes('internship active') ||
    s.includes('internship in progress') ||
    s.includes('internship running') ||
    s.includes('ready to join') ||
    s.includes('joined') ||
    s.includes('internship complete') ||
    s.includes('final completion') ||
    s === 'internship starts' ||
    s === 'internship completed' ||
    s === 'final completion'
  );
}
