import { lazy, Suspense, useEffect, useState } from "react";
import {
  BrowserRouter as Router,
  Navigate,
  Route,
  Routes,
  useLocation,
} from "react-router-dom";
import RouteSkeleton from "./components/RouteSkeleton";
import ScrollToTopButton from "./components/ScrollToTopButton";
import StudentLearningLoader from "./components/StudentLearningLoader";
import { ThemeProvider } from "./components/ThemeProvider";
import AnalyticsConsent from "./components/AnalyticsConsent";

const Home = lazy(() => import("./components/Home"));
const ContactPage = lazy(() => import("./pages/Contact"));
const ServicesPage = lazy(() => import("./pages/ServicesPage"));
const StudentsPage = lazy(() => import("./pages/StudentsPage"));
const PortfolioPage = lazy(() => import("./pages/PortfolioPage"));
const AdminPage = lazy(() => import("./pages/AdminPage"));
const PrivacyPage = lazy(() => import("./pages/PrivacyPage"));
const VerifyCertificatePage = lazy(() => import("./pages/VerifyCertificatePage"));

function StudentRoute() {
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    let isMounted = true;
    let delayTimer;
    const minimumDisplayTime = new Promise((resolve) => {
      delayTimer = window.setTimeout(resolve, 1100);
    });

    Promise.all([import("./pages/StudentsPage"), minimumDisplayTime]).then(() => {
      if (isMounted) setIsReady(true);
    });

    return () => {
      isMounted = false;
      window.clearTimeout(delayTimer);
    };
  }, []);

  if (!isReady) return <StudentLearningLoader />;

  return (
    <Suspense fallback={<StudentLearningLoader />}>
      <StudentsPage />
    </Suspense>
  );
}

function ScrollManager() {
  const location = useLocation();

  useEffect(() => {
    if (location.hash) {
      const targetId = location.hash.replace("#", "");

      window.requestAnimationFrame(() => {
        const target = document.getElementById(targetId);

        if (target) {
          target.scrollIntoView({ behavior: "smooth", block: "start" });
        }
      });

      return;
    }

    window.scrollTo({ top: 0, behavior: "auto" });
  }, [location.hash, location.pathname]);

  return null;
}

function App() {
  return (
    <ThemeProvider>
      <Router>
        <ScrollManager />
        <Suspense fallback={<RouteSkeleton />}>
          <Routes>
            <Route path="/" element={<StudentRoute />} />
            <Route path="/clients" element={<Home />} />
            <Route path="/services" element={<ServicesPage />} />
            <Route path="/students" element={<Navigate to="/" replace />} />
            <Route path="/contact" element={<ContactPage />} />
            <Route path="/portfolio" element={<PortfolioPage />} />
            <Route path="/admin" element={<AdminPage />} />
            <Route path="/privacy" element={<PrivacyPage />} />
            <Route path="/verify-certificate/:id?" element={<VerifyCertificatePage />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
        <ScrollToTopButton />
        <AnalyticsConsent />
      </Router>
    </ThemeProvider>
  );
}

export default App;
