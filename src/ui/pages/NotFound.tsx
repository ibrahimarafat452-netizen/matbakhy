import { SearchX } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { StateView } from '../components/ui/StateView';
import { TopBar } from '../components/layout/TopBar';
import { S } from '../strings/ar';
export default function NotFound() {
  const nav = useNavigate();
  return <div className="min-h-dvh"><TopBar onBack={() => nav('/')} /><StateView h1 icon={SearchX} title={S.errors.notFoundPage.title} text={S.errors.notFoundPage.text} action={S.errors.notFoundPage.action} onAction={() => nav('/')} pose="sad" /></div>;
}
