import { Routes as RouterRoutes, Route, Navigate } from 'react-router-dom';
import EditorWorkspace from '../features/editor/EditorWorkspace';
import NetworkView from '../features/graph/NetworkView';

export default function AppRoutes() {
  return (
    <RouterRoutes>
      <Route path="/" element={<Navigate to="/wiki/home" replace />} />
      <Route path="/wiki/:docId" element={<EditorWorkspace />} />
      <Route path="/graph" element={<NetworkView />} />
      <Route path="/graph/:docId" element={<NetworkView />} />
    </RouterRoutes>
  );
}
