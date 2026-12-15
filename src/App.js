import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { AuthProvider, useAuth } from "./context/AuthContext";
import RoleRoute from "./components/RoleRoute";
import Layout from "./components/Layout";
import Login from "./pages/Login";
import Signup from "./pages/Signup";
import ComingSoon from "./pages/ComingSoon";
import Profile from "./pages/Profile";
import Users from "./pages/admin/Users";
import Departments from "./pages/admin/Departments";
import AddUser from "./pages/admin/AddUser";
import { MENU } from "./menu";
import "./App.css";
import Registrations from "./pages/admin/Registrations";
import HodApplications from "./pages/admin/HodApplications";
import ApplyHod from "./pages/faculty/ApplyHod";
import Classes from "./pages/hod/Classes";
import AssignStudents from "./pages/hod/AssignStudents";
import Subjects from "./pages/hod/Subjects";
import AssignFaculty from "./pages/hod/AssignFaculty";
import FacultyHome from "./pages/faculty/FacultyHome";
import FacultyTasks from "./pages/hod/FacultyTasks";
import MyTasks from "./pages/faculty/MyTasks";
import { DialogProvider } from "./context/DialogContext";
import TestsExams from "./pages/faculty/TestsExams";
import MarksResults from "./pages/faculty/MarksResults";
import MyTests from "./pages/student/MyTests";
import TakeAttendance from "./pages/faculty/TakeAttendance";
import MyAttendance from "./pages/student/MyAttendance";
import UploadNotes from "./pages/faculty/UploadNotes";
import Submissions from "./pages/faculty/Submissions";
import Notes from "./pages/student/Notes";
import SubmitWork from "./pages/student/SubmitWork";
import Notices from "./pages/Notices";
import ReevalGrace from "./pages/student/ReevalGrace";
import Reevaluation from "./pages/faculty/Reevaluation";
import GraceRequests from "./pages/hod/GraceRequests";
import Committees from "./pages/Committees";
import StudentDashboard from "./pages/student/StudentDashboard";
import ParentPortal from "./pages/parent/ParentPortal";
import FacultyDashboard from "./pages/faculty/FacultyDashboard";
import HodDashboard from "./pages/hod/HodDashboard";
import BatchPerformance from "./pages/hod/BatchPerformance";
import AdminDashboard from "./pages/admin/AdminDashboard";

// "/" sends each user to their own home: /admin, /hod, /faculty, /student, /parent
function HomeRedirect() {
  const { user, loading } = useAuth();
  if (loading) return <p className="center">Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  return <Navigate to={`/${user.role}`} replace />;
}

// Built pages. Add each new page here:  "/path": <Component />
const PAGES = {
  "/admin/registrations": <Registrations />,
  "/admin/add-user": <AddUser />,
  "/admin/hod-applications": <HodApplications />,
  "/admin/users": <Users />,
  "/admin/departments": <Departments />,
  "/faculty/apply-hod": <ApplyHod />,
  "/hod/classes": <Classes />,
  "/hod/students": <AssignStudents />,
  "/hod/subjects": <Subjects />,
  "/hod/faculty-assign": <AssignFaculty />,
  "/faculty": <FacultyDashboard />,
  "/hod/faculty-tasks": <FacultyTasks />,
  "/faculty/tasks": <MyTasks />,
  "/faculty/tests": <TestsExams />,
  "/faculty/marks": <MarksResults />,
  "/hod/tests": <TestsExams />,
  "/hod/marks": <MarksResults />,
  "/student/tests": <MyTests />,
  "/hod/attendance": <TakeAttendance />,
  "/faculty/attendance": <TakeAttendance />,
  "/student/attendance": <MyAttendance />,
  "/hod/notes": <UploadNotes />,
  "/hod/submissions": <Submissions />,
  "/faculty/notes": <UploadNotes />,
  "/faculty/submissions": <Submissions />,
  "/student/notes": <Notes />,
  "/student/submit": <SubmitWork />,
  "/admin/notices": <Notices />,
  "/hod/notices": <Notices />,
  "/faculty/notices": <Notices />,
  "/student/notices": <Notices />,
  "/parent/notices": <Notices />,
  "/student/re-eval": <ReevalGrace />,
  "/faculty/re-eval": <Reevaluation />,
  "/hod/re-eval": <Reevaluation />,
  "/hod/grace": <GraceRequests />,
  "/student/committees": <Committees />,
  "/faculty/committees": <Committees />,
  "/hod/committees": <Committees />,
  "/student": <StudentDashboard />,
  "/admin": <AdminDashboard />,
  "/hod": <HodDashboard />,
  "/hod/batch": <BatchPerformance />,
  "/parent": <ParentPortal section="all" />,
  "/parent/attendance": <ParentPortal section="attendance" />,
  "/parent/marks": <ParentPortal section="marks" />,
}

// Turn the MENU into routes, each locked to its role
const roleRoutes = Object.entries(MENU).flatMap(([role, items]) =>
  items.map((item) => (
    <Route
      key={item.path}
      path={item.path}
      element={
        <RoleRoute roles={[role]}>
          {PAGES[item.path] || <ComingSoon title={item.label} />}
        </RoleRoute>
      }
    />
  ))
);

function App() {
  return (
    <AuthProvider>
      <DialogProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Login />} />
            <Route path="/signup" element={<Signup />} />
            <Route path="/" element={<HomeRedirect />} />

            {/* Everything inside needs login and shows the sidebar */}
            <Route element={<RoleRoute><Layout /></RoleRoute>}>
              {roleRoutes}
              <Route path="/calendar" element={<ComingSoon title="Calendar" />} />
              <Route path="/profile" element={<Profile />} />
            </Route>

            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </DialogProvider>
    </AuthProvider>
  );
}

export default App;