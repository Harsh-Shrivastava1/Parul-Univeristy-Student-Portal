import React, { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { CheckCircle2, Circle, Clock, FileText } from 'lucide-react';
import { applicationService } from '../services/applicationService';
import { documentService } from '../services/documentService';
import { useAuth } from '../hooks/useAuth';
import type { Application, ApplicationStatus } from '../types';
import { PageHeader } from '../components/shared/PageHeader';
import { StatusBadge } from '../components/shared/StatusBadge';
import { Button } from '../components/ui/button';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Progress } from '../components/ui/progress';
import { Skeleton } from '../components/ui/skeleton';
import { EmptyState } from '../components/shared/EmptyState';
import { formatDate, formatDateTime } from '../lib/dateUtils';
import { isAttendanceFormAvailable } from '../lib/statusUtils';
import { toast } from 'sonner';
import { useLiveLoad } from '../hooks/useLiveLoad';

// The steps that actually happen (Dec 2026): Application Submitted →
// Interview Scheduled → Round 1 Complete → Round 2 training started →
// Round 2 training completed → Joining → Internship Completed. The older
// list also had Under Review, Interview Completed, Assigned to Respective Cell,
// Training Assigned and Returned to Internship Cell, which nothing ever
// records, so they showed as ticked steps with no date.
const TIMELINE_STEPS: ApplicationStatus[] = [
  'Applied',
  'Interview Scheduled',
  'Selected',
  'Training Starts',
  'Training Completed',
  'Internship Starts',
  'Internship Completed',
];

const STATUS_DESCRIPTIONS: Record<ApplicationStatus, string> = {
  Applied: 'Your application has been submitted and is awaiting initial review.',
  'Under Review': 'The department coordinator is reviewing your application and profile.',
  'Interview Scheduled': 'Your interview has been scheduled.',
  'Interview Completed': 'Your interview has been completed. Awaiting results.',
  Selected: 'You have cleared Round 1 and been selected for Round 2, training in your assigned department.',
  'Assigned to Respective Cell': 'You have been assigned to your respective cell.',
  'Training Assigned': 'A training program has been assigned to you.',
  'Training Starts': 'Your training has commenced. Please ensure your attendance.',
  'Training Completed': 'Training completed successfully.',
  'Returned to TEC Cell': 'Training is finished, returning control to the Internship Cell for final placement.',
  'Internship Starts': 'Your internship has officially started.',
  'Internship Completed': 'Internship completed successfully. Collect your certificate from the Internship Cell office.',
  'Final Completion': 'Internship journey completed. Collect your certificate from the Internship Cell office.',
  Rejected: 'Your application was not selected. Do not be discouraged — apply for other opportunities.',
  'Rejected by Department': 'The department did not select you for this internship. Do not be discouraged — apply for other opportunities.',
  Terminated: 'Your internship has been terminated. Please contact the Internship Cell for more details.',
};

/**
 * Closed by the department or terminated after joining: the student had got
 * further than "Applied", so the timeline shows the steps they actually
 * reached (read from their history), then the closing step in red.
 */
const LATE_CLOSES: ApplicationStatus[] = ['Rejected by Department', 'Terminated'];
const LATE_CLOSE_FALLBACK: Record<string, ApplicationStatus> = {
  'Rejected by Department': 'Selected',
  Terminated: 'Internship Starts',
};
function stepsBeforeClose(app: Application): ApplicationStatus[] {
  const reached = app.timeline
    .map((t) => TIMELINE_STEPS.indexOf(t.status))
    .filter((i) => i >= 0);
  const fallback = TIMELINE_STEPS.indexOf(LATE_CLOSE_FALLBACK[app.status] ?? 'Applied');
  const last = Math.max(fallback, ...reached);
  return TIMELINE_STEPS.slice(0, last + 1).filter((s) => s === 'Applied' || app.timeline.some((t) => t.status === s) || TIMELINE_STEPS.indexOf(s) <= fallback);
}

function getProgressPercent(status: ApplicationStatus, app?: Application | null): number {
  if (status === 'Rejected') return 33;
  if (LATE_CLOSES.includes(status) && app) {
    const steps = stepsBeforeClose(app);
    return Math.round((TIMELINE_STEPS.indexOf(steps[steps.length - 1]) / (TIMELINE_STEPS.length - 1)) * 100);
  }
  const idx = TIMELINE_STEPS.indexOf(status);
  if (idx < 0) return 0;
  return Math.round(((idx) / (TIMELINE_STEPS.length - 1)) * 100);
}

function getAssignedCell(app?: Application | null): string | undefined {
  return app?.assignedDepartment || app?.assignedCell || undefined;
}

function getStepTitle(step: ApplicationStatus, app?: Application | null): string {
  if (step === 'Assigned to Respective Cell') {
    const cell = getAssignedCell(app);
    if (cell) return `Assigned to ${cell}`;
  }
  // The status key predates the rename; only the title shown here changes.
  if (step === 'Returned to TEC Cell') return 'Returned to Internship Cell';
  // Same step names as the Internship Cell's timeline. The interview is
  // Round 1; department training is Round 2.
  const TITLES: Partial<Record<ApplicationStatus, string>> = {
    Applied: 'Application Submitted',
    Selected: 'Round 1 Complete',
    'Training Starts': 'Round 2 — Training Started',
    'Training Completed': 'Round 2 — Training Completed',
    'Internship Starts': 'Joining',
  };
  return TITLES[step] ?? step;
}

function getStepDescription(step: ApplicationStatus, app?: Application | null, notes?: string): string {
  // The department / Internship Cell write these entries for staff ("HR
  // rejected the student. Reason: …", "terminated by <officer>"). The student
  // gets the fixed message instead.
  if (LATE_CLOSES.includes(step)) return STATUS_DESCRIPTIONS[step];
  const cell = getAssignedCell(app);
  if (step === 'Selected') return `You cleared Round 1 and were selected for Round 2${cell ? `: training in ${cell}` : ''}.`;
  if (step === 'Assigned to Respective Cell' && cell) {
    if (!notes || notes.toLowerCase().includes('respective cell') || notes.trim() === 'Assigned to Respective Cell') {
      return `You have been assigned to ${cell}.`;
    }
  }
  if (notes) return notes;
  if (step === 'Assigned to Respective Cell' && cell) {
    return `You have been assigned to ${cell}.`;
  }
  return STATUS_DESCRIPTIONS[step] || '';
}



const ApplicationStatus: React.FC = () => {
  const { user } = useAuth();
  const navigate = useNavigate();
  // /applications/:id/status opens that application. The id used to be
  // ignored, so "View status" always showed the student's first application.
  const { id: routeId } = useParams<{ id: string }>();
  const [applications, setApplications] = useState<Application[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState<string>(routeId ?? '');
  const [downloadingAttendance, setDownloadingAttendance] = useState(false);
  const [downloadingApp, setDownloadingApp] = useState(false);

  useLiveLoad(async () => {
    if (!user) return;
    try {
      const apps = await applicationService.getApplications(user.id);
      setApplications(apps);
      // Keep the student's pick across refreshes; fall back to the first one.
      setSelectedId((cur) => (apps.some((a) => a.id === cur) ? cur : apps[0]?.id ?? ''));
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  // Another "View status" while this page is open: follow the new URL.
  const [lastRouteId, setLastRouteId] = useState(routeId);
  if (routeId !== lastRouteId) {
    setLastRouteId(routeId);
    if (routeId) setSelectedId(routeId);
  }

  const currentApp = applications.find((a) => a.id === selectedId);
  const progress = currentApp ? getProgressPercent(currentApp.status, currentApp) : 0;
  const isRejected = currentApp?.status === 'Rejected';
  const isLateClose = !!currentApp && LATE_CLOSES.includes(currentApp.status);
  const effectiveSteps = isRejected
    ? (['Applied', ...(currentApp.timeline.some((t) => t.status === 'Interview Scheduled') ? ['Interview Scheduled'] : []), 'Rejected'] as ApplicationStatus[])
    : isLateClose
      ? [...stepsBeforeClose(currentApp), currentApp.status]
      : TIMELINE_STEPS;
  const showAttendanceDownload = currentApp ? isAttendanceFormAvailable(currentApp.status) : false;

  // The filled candidate application form is regenerated client-side from the
  // stored formData — available from the moment the application is submitted.
  const handleDownloadApplicationForm = async () => {
    if (!currentApp) return;
    setDownloadingApp(true);
    try {
      await documentService.download(
        currentApp.id,
        'application-pdf',
        `Application_Form_${currentApp.id}.pdf`,
        currentApp,
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not generate the application form.');
    } finally {
      setDownloadingApp(false);
    }
  };

  const handleDownloadTrainingForm = async () => {
    if (!currentApp) return;
    setDownloadingAttendance(true);
    try {
      await documentService.download(
        currentApp.id,
        'training-application',
        `Training_Application_${currentApp.id}.pdf`
      );
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Training application form is not available yet.');
    } finally {
      setDownloadingAttendance(false);
    }
  };

  return (
    <div>
      <PageHeader
        title="Application Status"
        subtitle="Track the progress of your internship applications"
        breadcrumbs={[{ label: 'Dashboard', href: '/' }, { label: 'Application Status' }]}
      />

      {loading ? (
        <div className="space-y-4">
          <Skeleton className="h-12 rounded-xl w-72" />
          <Skeleton className="h-96 rounded-2xl" />
        </div>
      ) : applications.length === 0 ? (
        <EmptyState
          icon={<FileText size={28} />}
          title="No applications yet"
          description="Apply for internships to track your application status here."
          action={<Button onClick={() => navigate('/internships')} className="bg-blue-600 hover:bg-blue-700">Browse Internships</Button>}
        />
      ) : (
        <div className="space-y-6">
          {/* Application selector */}
          {applications.length > 1 && (
            <div className="flex items-center gap-3 flex-wrap">
              <p className="text-sm text-zinc-500 font-medium">Select Application:</p>
              <Select value={selectedId} onValueChange={setSelectedId}>
                <SelectTrigger className="w-72 border-zinc-300 bg-white">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {applications.map((app) => (
                    <SelectItem key={app.id} value={app.id}>
                      {app.id} — {app.internship.postName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          )}

          {currentApp && (
            <motion.div key={currentApp.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
              {/* Header card */}
              <div className="bg-white border border-zinc-200 rounded-2xl p-6 mb-6">
                <div className="flex flex-wrap items-start justify-between gap-4 mb-5">
                  <div>
                    <h2 className="text-lg font-bold text-zinc-900">{currentApp.internship.postName}</h2>
                    {currentApp.assignedDepartment && (
                      <p className="text-sm text-blue-700 mt-0.5 font-medium">
                        Training Department: {currentApp.assignedDepartment}
                      </p>
                    )}
                    <p className="text-xs text-zinc-400 mt-1 font-mono">{currentApp.id}</p>
                  </div>
                  <div className="text-right">
                    <StatusBadge status={currentApp.status} />
                    <p className="text-xs text-zinc-400 mt-1">
                      Applied: {formatDate(currentApp.appliedDate)}
                    </p>
                  </div>
                </div>

                {/* Progress bar */}
                <div className="space-y-2">
                  <div className="flex justify-between text-xs text-zinc-500">
                    <span>Progress</span>
                    <span>{progress}%</span>
                  </div>
                  <Progress
                    value={progress}
                    className="h-2.5 bg-zinc-100 [&>div]:bg-blue-600"
                  />
                  <p className="text-xs text-zinc-500 mt-2 leading-relaxed">
                    {getStepDescription(currentApp.status, currentApp)}
                  </p>
                </div>

                {/* Attendance form download — shown only after internship starts */}
                {showAttendanceDownload && (
                  <div className="mt-4 pt-4 border-t border-zinc-100">
                    <Button
                      variant="outline"
                      onClick={handleDownloadTrainingForm}
                      disabled={downloadingAttendance}
                      className="gap-2 border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 hover:text-blue-800"
                    >
                      <FileText size={16} />
                      {downloadingAttendance ? 'Downloading…' : 'Download Training Attendance Application Form'}
                    </Button>
                  </div>
                )}
              </div>

              {/* Timeline */}
              <div className="bg-white border border-zinc-200 rounded-2xl p-6">
                <h3 className="font-semibold text-zinc-900 mb-6">Application Timeline</h3>
                <div className="relative">
                  {/* Vertical line */}
                  <div className="absolute left-4 top-5 bottom-5 w-0.5 bg-zinc-100" />

                  <div className="space-y-0">
                    {effectiveSteps.map((step, idx) => {
                      // The latest entry for the step: Ready To Join and Joined both map to
                      // "Joining", and once joined that is what the step should say.
                      const timelineEntry = [...currentApp.timeline].reverse().find((t) => t.status === step);
                      const currentStepIndex = effectiveSteps.indexOf(currentApp.status);
                      const isDone = idx < currentStepIndex || (idx === currentStepIndex && step !== 'Applied');
                      const isCurrent = idx === currentStepIndex;
                      const isFuture = idx > currentStepIndex;
                      const isReject = step === 'Rejected' || LATE_CLOSES.includes(step);

                      return (
                        <motion.div
                          key={step}
                          initial={{ opacity: 0, x: -10 }}
                          animate={{ opacity: 1, x: 0 }}
                          transition={{ delay: idx * 0.08 }}
                          className="relative flex gap-6 pb-8 last:pb-0"
                        >
                          {/* Icon */}
                          <div className="relative z-10 flex-shrink-0">
                            {isDone || isCurrent ? (
                              <div className={`w-8 h-8 rounded-full flex items-center justify-center ${
                                isReject ? 'bg-red-100' : isCurrent ? 'bg-blue-600' : 'bg-emerald-500'
                              }`}>
                                <CheckCircle2 size={16} className={isReject ? 'text-red-600' : 'text-white'} />
                              </div>
                            ) : (
                              <div className="w-8 h-8 rounded-full bg-zinc-100 flex items-center justify-center border-2 border-zinc-200">
                                <Circle size={14} className="text-zinc-400" />
                              </div>
                            )}
                            {/* Ping animation removed as per user request */}
                          </div>

                          {/* Content */}
                          <div className={`flex-1 pt-1 ${isFuture ? 'opacity-40' : ''}`}>
                            <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                              <p className={`font-semibold text-sm ${
                                isCurrent && !isReject ? 'text-blue-700' : isReject ? 'text-red-700' : 'text-zinc-900'
                              }`}>
                                {getStepTitle(step, currentApp)}
                                {isCurrent && (
                                  <span className="ml-2 text-xs bg-blue-100 text-blue-700 px-2 py-0.5 rounded-full font-medium">
                                    Current
                                  </span>
                                )}
                              </p>
                              {timelineEntry && (
                                <div className="flex items-center gap-1 text-xs text-zinc-400">
                                  <Clock size={11} />
                                  {formatDateTime(timelineEntry.timestamp)}
                                </div>
                              )}
                            </div>
                            {timelineEntry?.notes ? (
                              <p className="text-sm text-zinc-600 bg-zinc-50 rounded-lg px-3 py-2 border border-zinc-100 leading-relaxed">
                                {getStepDescription(step, currentApp, timelineEntry.notes)}
                              </p>
                            ) : null}
                            {/* Completed/current steps without a recorded timeline
                                entry show their meaning — never a misleading
                                "Pending update" under a green check. */}
                            {!timelineEntry && !isFuture && (
                              <p className="text-xs text-zinc-500">{getStepDescription(step, currentApp)}</p>
                            )}
                            {isFuture && (
                              <p className="text-xs text-zinc-400">{getStepDescription(step, currentApp)}</p>
                            )}
                            {step === 'Applied' && (
                              <div className="mt-2.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={handleDownloadApplicationForm}
                                  disabled={downloadingApp}
                                  className="h-8 gap-1.5 border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 hover:text-blue-800 text-xs font-medium"
                                >
                                  <FileText size={14} />
                                  {downloadingApp ? 'Downloading…' : 'Download Application Form'}
                                </Button>
                              </div>
                            )}
                            {step === 'Internship Starts' && isAttendanceFormAvailable(currentApp.status) && (
                              <div className="mt-2.5">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={handleDownloadTrainingForm}
                                  disabled={downloadingAttendance}
                                  className="h-8 gap-1.5 border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 hover:text-blue-800 text-xs font-medium"
                                >
                                  <FileText size={14} />
                                  {downloadingAttendance ? 'Downloading…' : 'Download Attendance Form'}
                                </Button>
                              </div>
                            )}
                          </div>
                        </motion.div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </motion.div>
          )}
        </div>
      )}
    </div>
  );
};

export default ApplicationStatus;
