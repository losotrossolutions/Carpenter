import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProjectCreatePage } from '@/pages/ProjectCreatePage';
import { ProjectWorkspacePage } from '@/pages/ProjectWorkspacePage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<ProjectCreatePage />} />
        <Route path="/project/:projectId" element={<ProjectWorkspacePage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
