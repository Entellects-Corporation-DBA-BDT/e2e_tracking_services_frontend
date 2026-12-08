import AiTools from "./pages/AiTools";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import SessionEntry from "./auth/SessionEntry";
import Dashboard from "./pages/Dashboard";
import AboutPage from "./pages/Aboutpage";
import ContactPage from "./pages/Contactpage";
import NewRegister from "./forms/NewRegister";
import Secure from "./components/Secure";
import { PermissionProvider } from "./auth/PermissionContext";
import { ThemeProvider } from "./auth/ThemeContext";
import GlobalThemeToggle from "./components/GlobalThemeToggle";
import ForbiddenPage from "./pages/ForbiddenPage";
import PublicW2Form from "./pages/PublicW2Form";
import PublicEmployeeOnboarding from "./pages/PublicEmployeeOnboarding";
function App() {
  return (
    <ThemeProvider>
      <BrowserRouter>
        <PermissionProvider>
          <GlobalThemeToggle />
          <Routes>
            <Route path="/" element={<SessionEntry />} />
            <Route path="/login" element={<SessionEntry />} />
            <Route path="/about" element={<AboutPage />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/register" element={<NewRegister />} />
            <Route path="/w2-form" element={<PublicW2Form />} />
            <Route path="/employee-onboarding/:token" element={<PublicEmployeeOnboarding />} />
            <Route path="/ai-tools/candidate-fit" element={<AiTools tool="candidate-fit" />} />
            <Route path="/ai-tools/job-agent" element={<AiTools tool="job-agent" />} />
            <Route path="/ai-tools/resume-match" element={<AiTools tool="resume-match" />} />
            <Route path="/ai-tools/interview-ready" element={<AiTools tool="interview-ready" />} />
            <Route
              path="/ai-tools/duplicate-checker"
              element={<AiTools tool="duplicate-checker" />}
            />
            <Route path="/ai-tools/document-check" element={<AiTools tool="document-check" />} />
            <Route path="/forbidden" element={<ForbiddenPage />} />
            <Route element={<Secure />}>
              <Route path="/dashboard/*" element={<Dashboard />} />
            </Route>
          </Routes>
        </PermissionProvider>
      </BrowserRouter>
    </ThemeProvider>
  );
}
export default App;
