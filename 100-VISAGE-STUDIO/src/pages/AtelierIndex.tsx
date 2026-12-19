import { Navigate } from 'react-router-dom'
import { useStudio } from '../store/studio'

/** Ouvre le dernier projet modifié, sinon l'écran de création */
export default function AtelierIndex() {
  const last = useStudio((s) => [...s.projects].sort((a, b) => b.updatedAt - a.updatedAt)[0])
  return <Navigate to={last ? `/atelier/${last.id}` : '/nouveau'} replace />
}
