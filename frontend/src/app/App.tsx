import { QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, type ComponentType, type ReactNode } from "react";
import { BrowserRouter, Navigate, Route, Routes, useLocation, useParams } from "react-router-dom";
import { AppShell } from "@/components/layout/AppShell";
import { Toaster } from "@/components/ui/Toaster";
import { AuthProvider } from "@/features/auth/AuthProvider";
import { FullScreenLoader, RequireAuth } from "@/features/auth/RequireAuth";
import { queryClient } from "@/lib/queryClient";
import { NotFoundPage } from "@/pages/NotFoundPage";

// Pages load on demand so the first paint (landing / login) stays small.
const named = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));

const ChatPage = named(() => import("@/pages/ChatPage"), "ChatPage");
const DashboardPage = named(() => import("@/pages/DashboardPage"), "DashboardPage");
const HistoryPage = named(() => import("@/pages/HistoryPage"), "HistoryPage");
const LandingPage = named(() => import("@/pages/LandingPage"), "LandingPage");
const LoginPage = named(() => import("@/pages/LoginPage"), "LoginPage");
const SignupPage = named(() => import("@/pages/LoginPage"), "SignupPage");
const ForgotPasswordPage = named(() => import("@/pages/LoginPage"), "ForgotPasswordPage");
const ResetPasswordPage = named(() => import("@/pages/LoginPage"), "ResetPasswordPage");
const ProfilePage = named(() => import("@/pages/ProfilePage"), "ProfilePage");
const ProjectsPage = named(() => import("@/pages/ProjectsPage"), "ProjectsPage");
const ProjectWorkspacePage = named(
  () => import("@/pages/ProjectWorkspacePage"),
  "ProjectWorkspacePage",
);
const QuizzesPage = named(() => import("@/pages/QuizzesPage"), "QuizzesPage");
const QuizTakePage = named(() => import("@/pages/QuizzesPage"), "QuizTakePage");
const RoadmapsPage = named(() => import("@/pages/RoadmapsPage"), "RoadmapsPage");
const RoadmapDetailPage = named(() => import("@/pages/RoadmapsPage"), "RoadmapDetailPage");
const SettingsPage = named(() => import("@/pages/SettingsPage"), "SettingsPage");

const app = (page: ReactNode) => (
  <RequireAuth>
    <AppShell>{page}</AppShell>
  </RequireAuth>
);

/** A new chat re-mounts when its ?mode= / ?project= / ?prompt= change, so the prefill applies. */
function NewChat() {
  const { search } = useLocation();
  return <ChatPage key={search} />;
}

/** Links from the earlier version used /c/:id. */
function LegacyChatRedirect() {
  const { conversationId } = useParams();
  return <Navigate to={`/chat/${conversationId}`} replace />;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <AuthProvider>
        <BrowserRouter>
          <Suspense fallback={<FullScreenLoader />}>
            <Routes>
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/signup" element={<SignupPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />

              <Route path="/dashboard" element={app(<DashboardPage />)} />
              <Route path="/chat" element={app(<NewChat />)} />
              <Route path="/chat/:conversationId" element={app(<ChatPage />)} />
              <Route path="/c/:conversationId" element={<LegacyChatRedirect />} />
              <Route path="/projects" element={app(<ProjectsPage />)} />
              <Route path="/projects/:projectId" element={app(<ProjectWorkspacePage />)} />
              <Route path="/roadmaps" element={app(<RoadmapsPage />)} />
              <Route path="/roadmaps/:roadmapId" element={app(<RoadmapDetailPage />)} />
              <Route path="/quizzes" element={app(<QuizzesPage />)} />
              <Route path="/quizzes/:quizId" element={app(<QuizTakePage />)} />
              <Route path="/history" element={app(<HistoryPage />)} />
              <Route path="/profile" element={app(<ProfilePage />)} />
              <Route path="/settings" element={app(<SettingsPage />)} />

              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
          <Toaster />
        </BrowserRouter>
      </AuthProvider>
    </QueryClientProvider>
  );
}
