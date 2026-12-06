import { useEffect } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AuthProvider, PrefsProvider } from './providers';
import { CustomerLayout, OrgLayout, PublicLayout, RegulatorLayout } from '../layouts/Layouts';
import { DemoControl } from '../components/demo/DemoControl';
import { services } from '../services';

import { Landing } from '../pages/Landing';
import { CustomerLogin, OrgLogin, RegulatorLogin, Register } from '../pages/auth/AuthPages';
import { CustomerHome } from '../pages/customer/CustomerHome';
import { AssistantChat } from '../pages/customer/AssistantChat';
import { VoiceAssistant } from '../pages/customer/VoiceAssistant';
import { SummaryReview } from '../pages/customer/SummaryReview';
import { CustomerCases, CustomerCaseDetail } from '../pages/customer/CustomerCases';
import { CustomerSettings } from '../pages/customer/CustomerSettings';
import { NotificationsPage } from '../pages/shared/NotificationsPage';
import { OrgInbox } from '../pages/org/OrgInbox';
import { OrgCaseDetail } from '../pages/org/OrgCaseDetail';
import { OrgTasks } from '../pages/org/OrgTasks';
import { Incidents } from '../pages/org/Incidents';
import { RegulatorOverview } from '../pages/regulator/RegulatorOverview';
import { RegulatorEscalations } from '../pages/regulator/RegulatorEscalations';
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
          <DeadlineMonitor />
          <Routes>
            <Route element={<PublicLayout />}>
              <Route index element={<Landing />} />
              <Route path="login" element={<CustomerLogin />} />
              <Route path="register" element={<Register />} />
              <Route path="org/login" element={<OrgLogin />} />
              <Route path="regulator/login" element={<RegulatorLogin />} />
            </Route>
            <Route path="app" element={<CustomerLayout />}>
              <Route index element={<CustomerHome />} />
              <Route path="assistant" element={<AssistantChat />} />
              <Route path="voice" element={<VoiceAssistant />} />
              <Route path="review" element={<SummaryReview />} />
              <Route path="cases" element={<CustomerCases />} />
              <Route path="cases/:id" element={<CustomerCaseDetail />} />
              <Route path="notifications" element={<NotificationsPage />} />
              <Route path="settings" element={<CustomerSettings />} />
            </Route>
            <Route path="org" element={<OrgLayout />}>
              <Route index element={<OrgInbox />} />
              <Route path="cases/:id" element={<OrgCaseDetail />} />
              <Route path="tasks" element={<OrgTasks />} />
              <Route path="incidents" element={<Incidents />} />
              <Route path="notifications" element={<NotificationsPage />} />
            </Route>
            <Route path="regulator" element={<RegulatorLayout />}>
              <Route index element={<RegulatorOverview />} />
              <Route path="escalations" element={<RegulatorEscalations />} />
              <Route path="providers" element={<RegulatorProviders />} />
              <Route path="cases" element={<RegulatorCases />} />
              <Route path="cases/:id" element={<RegulatorCaseDetail />} />
              <Route path="notifications" element={<NotificationsPage />} />
            </Route>
            <Route element={<PublicLayout />}>
              <Route path="*" element={<NotFound />} />
            </Route>
          </Routes>
          <DemoControl />
        </BrowserRouter>
      </AuthProvider>
    </PrefsProvider>
  );
}
