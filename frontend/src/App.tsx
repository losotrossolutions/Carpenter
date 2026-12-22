import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ProjectCreatePage } from '@/pages/ProjectCreatePage';
import { ProjectCutLayoutPage } from '@/pages/ProjectCutLayoutPage';
import { ProjectCutListPage } from '@/pages/ProjectCutListPage';
import { ProjectWorkspacePage } from '@/pages/ProjectWorkspacePage';

export function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/" element={<ProjectCreatePage />} />
        <Route path="/project/:projectId" element={<ProjectWorkspacePage />} />
        <Route path="/project/:projectId/despiece" element={<ProjectCutListPage />} />
        <Route path="/project/:projectId/corte" element={<ProjectCutLayoutPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
