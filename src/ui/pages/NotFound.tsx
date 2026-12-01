import { SearchX } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { StateView } from '../components/ui/StateView';
import { TopBar } from '../components/layout/TopBar';
import { S } from '../strings/ar';
export default function NotFound() {
  const nav = useNavigate();
  return <div className="min-h-dvh"><TopBar onBack={() => nav('/')} /><StateView icon={SearchX} title={S.errors.notFound.title} text={S.errors.notFound.text} action={S.errors.notFound.action} onAction={() => nav('/')} /></div>;
}
