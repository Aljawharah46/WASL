import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, PrefsProvider } from './providers';
import { CustomerLayout, OrgLayout, RegulatorLayout } from '../layouts/Layouts';
import { DemoControl } from '../components/demo/DemoControl';
import { AccessibilityProvider } from '../components/a11y/AccessibilityPanel';
import { services } from '../services';

import { Landing } from '../pages/Landing';
import { HomeShell } from '../pages/home/HomeShell';
import { EntitiesPage, JourneyPage } from '../pages/home/InfoPages';
import { CustomerLogin, OrgLogin, Register } from '../pages/auth/AuthPages';
import { CstPortal } from '../pages/auth/CstPortal';
import { CustomerHome } from '../pages/customer/CustomerHome';
import { AssistantChat } from '../pages/customer/AssistantChat';
import { VoiceAssistant } from '../pages/customer/VoiceAssistant';
import { SummaryReview } from '../pages/customer/SummaryReview';
import { CustomerCases } from '../pages/customer/CustomerCases';
import { CustomerSettings } from '../pages/customer/CustomerSettings';
import { NotificationsPage } from '../pages/shared/NotificationsPage';
import { OrgInbox } from '../pages/org/OrgInbox';
import { OrgCaseDetail } from '../pages/org/OrgCaseDetail';
import { OrgTasks } from '../pages/org/OrgTasks';
import { RegulatorOverview } from '../pages/regulator/RegulatorOverview';
import { RegulatorReview } from '../pages/regulator/RegulatorReview';
import { RegulatorIncidents } from '../pages/regulator/RegulatorIncidents';
import { RegulatorProviders } from '../pages/regulator/RegulatorProviders';
import { RegulatorCases, RegulatorCaseDetail } from '../pages/regulator/RegulatorCases';
import { NotFound } from '../pages/NotFound';

/** Background deadline monitor (prototype): marks overdue cases and escalates them. */
function DeadlineMonitor() {
  useEffect(() => {
    services.cases.runDeadlineCheck();
    const id = window.setInterval(() => services.cases.runDeadlineCheck(), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return null;
}

export function App() {
  return (
    <PrefsProvider>
      <AuthProvider>
        <BrowserRouter>
          <AccessibilityProvider>
          <DeadlineMonitor />
          <Routes>
            {/* public site (my.gov.sa-style homepage + info pages) */}
            <Route element={<HomeShell />}>
              <Route index element={<Landing />} />
              <Route path="entities" element={<EntitiesPage />} />
              <Route path="journey" element={<JourneyPage />} />
              {/* sign-in pages share the same public header/footer */}
              <Route path="login" element={<CustomerLogin />} />
              <Route path="register" element={<Register />} />
              <Route path="org/login" element={<OrgLogin />} />
              <Route path="*" element={<NotFound />} />
            </Route>
            <Route path="entities.html" element={<Navigate to="/entities" replace />} />
            <Route path="journey.html" element={<Navigate to="/journey" replace />} />
            {/* portal entry aliases used by the homepage */}
            <Route path="individuals" element={<Navigate to="/login" replace />} />
            <Route path="entities-portal" element={<Navigate to="/org/login" replace />} />
            {/* private staff sign-in — intentionally not linked from any public page */}
            <Route path="cst-portal" element={<CstPortal />} />
            <Route path="app" element={<CustomerLayout />}>
              <Route index element={<CustomerHome />} />
              <Route path="assistant" element={<AssistantChat />} />
              <Route path="voice" element={<VoiceAssistant />} />
              <Route path="review" element={<SummaryReview />} />
              <Route path="cases" element={<CustomerCases />} />
              <Route path="cases/:id" element={<CustomerCases />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="settings" element={<CustomerSettings />} />
            </Route>
            <Route path="org" element={<OrgLayout />}>
              <Route index element={<OrgInbox />} />
              <Route path="cases/:id" element={<OrgCaseDetail />} />
              <Route path="tasks" element={<OrgTasks />} />
              {/* incident monitoring & routing review moved to the oversight portal — old URL is not reachable here */}
              <Route path="incidents" element={<Navigate to="/org" replace />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="*" element={<Navigate to="/org" replace />} />
            </Route>
            <Route path="regulator" element={<RegulatorLayout />}>
              <Route index element={<RegulatorOverview />} />
              <Route path="review" element={<RegulatorReview />} />
              <Route path="escalations" element={<Navigate to="/regulator/review" replace />} />
              <Route path="incidents" element={<RegulatorIncidents />} />
              <Route path="providers" element={<RegulatorProviders />} />
              <Route path="cases" element={<RegulatorCases />} />
              <Route path="cases/:id" element={<RegulatorCaseDetail />} />
              <Route path="notifications" element={<NotificationsPage />} />
            </Route>
          </Routes>
          <DemoControl />
          </AccessibilityProvider>
        </BrowserRouter>
      </AuthProvider>
    </PrefsProvider>
  );
}
