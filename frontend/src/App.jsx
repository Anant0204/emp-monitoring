import { BrowserRouter as Router, Routes, Route, Navigate, useParams } from 'react-router-dom';
import { DashboardLayout } from './layouts/DashboardLayout';
import { Dashboard } from './pages/Dashboard';
import { TimeAndAttendance } from './pages/TimeAndAttendance';
import { ActivitiesTimeline } from './pages/ActivitiesTimeline';
import { ScreenshotMonitoring } from './pages/ScreenshotMonitoring';
import { EmployeeManagement } from './pages/EmployeeManagement';
import { EmployeeProfile } from './pages/EmployeeProfile';
import { Settings } from './pages/Settings';
// Attendance is now part of TimeAndAttendance
import { LocationTracking } from './pages/LocationTracking';
import { TasksProjects } from './pages/TasksProjects';
import { Reports } from './pages/Reports';
import { WorkType } from './pages/reports/WorkType';
import { ScheduleAdherence } from './pages/reports/ScheduleAdherence';
import { WorkloadDistribution } from './pages/reports/WorkloadDistribution';
import { AppsWebsites } from './pages/reports/AppsWebsites';
import { LocationInsights } from './pages/reports/LocationInsights';
import { Payroll } from './pages/Payroll';
import { MyPayslip } from './pages/MyPayslip';
import { Alerts } from './pages/Alerts';
import { Notifications } from './pages/Notifications';
import { Compliance } from './pages/Compliance';
import { RealTimeInsights } from './pages/RealTimeInsights';
import { Teams } from './pages/Teams';
import { Projects } from './pages/Projects';
import { AgentManagement } from './pages/AgentManagement';
import { SetupPassword } from './pages/SetupPassword';
import { SetupAgent } from './pages/SetupAgent';
import { Landing } from './pages/Landing';
import { WorkloadDistributionSettings } from './pages/settings/reports/WorkloadDistributionSettings';
import { AlertsLayout } from './pages/settings/alerts/AlertsLayout';
import { AttendanceAlerts } from './pages/settings/alerts/AttendanceAlerts';
import { SecurityAlerts } from './pages/settings/alerts/SecurityAlerts';
import { ShiftScheduling } from './pages/settings/alerts/ShiftScheduling';
import { OtherAlerts } from './pages/settings/alerts/OtherAlerts';
import { AuditLogs } from './pages/settings/AuditLogs';
import { AiControl } from './pages/settings/AiControl';
import { PayrollRules } from './pages/settings/PayrollRules';
import { EmailReports } from './pages/settings/EmailReports';
import { BillingLayout } from './pages/settings/billing/BillingLayout';
import { ManualTime } from './pages/settings/ManualTime';
import { Organization } from './pages/settings/Organization';
import { PersonalSettings } from './pages/settings/PersonalSettings';
import { Privacy } from './pages/settings/Privacy';
import { PrivacyOverview } from './components/privacy/PrivacyOverview';
import { PrivacyCompliance } from './components/privacy/PrivacyCompliance';
import { ProductivityApps } from './pages/settings/ProductivityApps';
import { SecurityLanding } from './pages/settings/SecurityLanding';
import { SamlWizard } from './pages/settings/SamlWizard';
import { TrackingSettings } from './pages/settings/TrackingSettings';
import { AdvancedTrackingSettings } from './pages/settings/AdvancedTrackingSettings';
import { ManageOrgGroups } from './pages/settings/ManageOrgGroups';
import { Utilization } from './pages/settings/Utilization';
import { Plans } from './pages/settings/billing/Plans';
import { AddOns } from './pages/settings/billing/AddOns';
import ProcessMining from './pages/reports/ProcessMining';
import ComplianceReadiness from './pages/compliance/ComplianceReadiness';
import { ProtectedRoute, PublicRoute, RoleRoute } from './components/ProtectedRoute';
import { ManageUsers } from './pages/settings/ManageUsers';
import { RealTimeProvider } from './hooks/RealTimeContext';
import { WorkSessionRequired } from './components/employee/WorkSessionRequired';

import { useEffect } from 'react';
import { useAuthStore } from './store/authStore';

import authService from './services/authService';
import { ToastProvider } from './context/ToastContext';

// Old /time-cost links open the Time & Cost tab inside Projects
function TimeCostRedirect() {
    const { rolePath } = useParams();
    return <Navigate to={`/${rolePath}/projects?view=time-cost`} replace />;
}

function App() {
    const { isAuthenticated, role, setSession } = useAuthStore();

    useEffect(() => {
        // Cleanup malformed URLs
        if (window.location.pathname.includes('/undefined')) {
            console.warn('URL contains "undefined", cleaning up...');
            window.location.href = '/';
            return;
        }

        const initAuth = async () => {
            const savedToken = localStorage.getItem('token');

            // If we have no token, make sure we are logged out in store
            if (!savedToken) {
                if (isAuthenticated) useAuthStore.getState().logout();
                return;
            }

            // Sync active user session & live attendance from server
            if (savedToken) {
                try {
                    const response = await authService.getCurrentUser();
                    if (response.success && response.data) {
                        setSession(response.data);
                    }
                } catch (error) {
                    console.error('Auth refresh check:', error.message);
                    if (error.response?.status === 401) {
                        localStorage.removeItem('token');
                        useAuthStore.getState().logout();
                    }
                }
            }
        };

        initAuth();
    }, [isAuthenticated, role, setSession]);

    return (
        <ToastProvider>
            <RealTimeProvider>
                <Router future={{ v7_relativeSplatPath: true, v7_startTransition: true }}>
                    <Routes>
                        {/* Public Routes */}
                        <Route path="/login" element={<PublicRoute><Landing openLogin /></PublicRoute>} />
                        <Route path="/setup-password" element={<PublicRoute><SetupPassword /></PublicRoute>} />
                        <Route path="/setup-agent" element={<SetupAgent />} />

                        {/* Special Monitoring Route */}
                        <Route path="/employee/work-session" element={
                            <RoleRoute allowedRoles={['EMPLOYEE']}>
                                <WorkSessionRequired />
                            </RoleRoute>
                        } />

                        {/* Protected Dashboard Routes */}
                        <Route path="/" element={<Landing />} />
                        <Route path="/:rolePath/*" element={
                            <ProtectedRoute>
                                <DashboardLayout>
                                    <Routes>
                                        <Route path="/" element={<Dashboard />} />
                                        <Route path="real-time" element={
                                            <RoleRoute allowedRoles={['ADMIN', 'MANAGER']}>
                                                <RealTimeInsights />
                                            </RoleRoute>
                                        } />
                                        <Route path="time-attendance" element={<TimeAndAttendance />} />
                                        <Route path="activities" element={<ActivitiesTimeline />} />
                                        <Route path="screenshots" element={
                                            <RoleRoute allowedRoles={['ADMIN', 'MANAGER']}>
                                                <ScreenshotMonitoring />
                                            </RoleRoute>
                                        } />
                                        <Route path="location" element={
                                            <RoleRoute allowedRoles={['ADMIN', 'MANAGER']}>
                                                <LocationTracking />
                                            </RoleRoute>
                                        } />
                                        <Route path="tasks" element={<TasksProjects />} />

                                        <Route path="reports" element={
                                            <RoleRoute allowedRoles={['ADMIN', 'MANAGER']}>
                                                <Reports />
                                            </RoleRoute>
                                        }>
                                            <Route index element={<Navigate to="work-type" replace />} />
                                            <Route path="work-type" element={<WorkType />} />
                                            <Route path="schedule-adherence" element={<ScheduleAdherence />} />
                                            <Route path="workload-distribution" element={<WorkloadDistribution />} />
                                            <Route path="apps-websites" element={<AppsWebsites />} />
                                            <Route path="location-insights" element={<LocationInsights />} />
                                            <Route path="process-mining" element={<ProcessMining />} />
                                        </Route>
                                        <Route path="payroll" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <Payroll />
                                            </RoleRoute>
                                        } />
                                        {/* Time & Cost now lives in the Projects page; old links land there */}
                                        <Route path="time-cost" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <TimeCostRedirect />
                                            </RoleRoute>
                                        } />
                                        <Route path="my-payslip" element={
                                            <RoleRoute allowedRoles={['EMPLOYEE', 'MANAGER']}>
                                                <MyPayslip />
                                            </RoleRoute>
                                        } />
                                        <Route path="alerts" element={
                                            <RoleRoute allowedRoles={['ADMIN', 'MANAGER']}>
                                                <Alerts />
                                            </RoleRoute>
                                        } />
                                        <Route path="notifications" element={<Notifications />} />
                                        <Route path="employees" element={
                                            <RoleRoute allowedRoles={['ADMIN', 'MANAGER']}>
                                                <EmployeeManagement />
                                            </RoleRoute>
                                        } />
                                        <Route path="employees/:id" element={
                                            <RoleRoute allowedRoles={['ADMIN', 'MANAGER']}>
                                                <EmployeeProfile />
                                            </RoleRoute>
                                        } />
                                        <Route path="teams" element={
                                            <RoleRoute allowedRoles={['ADMIN', 'MANAGER']}>
                                                <Teams />
                                            </RoleRoute>
                                        } />
                                        <Route path="projects" element={<Projects />} />
                                        <Route path="agents" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <AgentManagement />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <Settings />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/reports/workload-distribution" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <WorkloadDistributionSettings />
                                            </RoleRoute>
                                        } />

                                        <Route path="settings/alerts" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <AlertsLayout />
                                            </RoleRoute>
                                        }>
                                            <Route index element={<Navigate to="attendance" replace />} />
                                            <Route path="attendance" element={<AttendanceAlerts />} />
                                            <Route path="security" element={<SecurityAlerts />} />
                                            <Route path="shift-scheduling" element={<ShiftScheduling />} />
                                            <Route path="other" element={<OtherAlerts />} />
                                        </Route>
                                        <Route path="settings/productivity/apps" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <ProductivityApps />
                                            </RoleRoute>
                                        } />

                                        <Route path="settings/ai-control" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <AiControl />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/payroll-rules" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <PayrollRules />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/audit-logs" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <AuditLogs />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/email-reports" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <EmailReports />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/manual-time" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <ManualTime />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/organization" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <Organization />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/personal" element={<PersonalSettings />} />
                                        <Route path="settings/security" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <SecurityLanding />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/security/saml" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <SamlWizard />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/tracking" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <TrackingSettings />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/tracking/advanced" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <><TrackingSettings /><AdvancedTrackingSettings /></>
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/user-management/users" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <ManageUsers />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/user-management/org-groups" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <ManageOrgGroups />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/utilization" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <Utilization />
                                            </RoleRoute>
                                        } />
                                        <Route path="settings/privacy" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <Privacy />
                                            </RoleRoute>
                                        }>
                                            <Route index element={<Navigate to="overview" replace />} />
                                            <Route path="overview" element={<PrivacyOverview />} />
                                            <Route path="compliance" element={<PrivacyCompliance />} />
                                        </Route>

                                        <Route path="settings/billing" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <BillingLayout />
                                            </RoleRoute>
                                        }>
                                            <Route index element={<Navigate to="plans" replace />} />
                                            <Route path="plans" element={<Plans />} />
                                            <Route path="add-ons" element={<AddOns />} />
                                        </Route>

                                        <Route path="compliance" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <Compliance />
                                            </RoleRoute>
                                        } />
                                        <Route path="compliance/readiness" element={
                                            <RoleRoute allowedRoles={['ADMIN']}>
                                                <ComplianceReadiness />
                                            </RoleRoute>
                                        } />
                                        <Route path="*" element={<Navigate to="/" replace />} />
                                    </Routes>
                                </DashboardLayout>
                            </ProtectedRoute>
                        } />
                    </Routes>
                </Router>
            </RealTimeProvider>
        </ToastProvider>
    );
}

export default App;
