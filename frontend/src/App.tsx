import { installClickMotion } from './utils/clickMotion';
import { lazy, Suspense, useEffect, useState } from 'react';
import EntryPage from './pages/EntryPage';
import type { CityTransitionReadyPayload } from './components/CityTransition';
import ResilioErrorBoundary from './components/ResilioErrorBoundary';
import { initProductionPrewarm } from './utils/prewarm';
import { invalidateCityCache } from './utils/cityCache';
import { API } from './utils/api';
import './workspace.css';
import './motion.css';
import './grove.css';

const MapView = lazy(()=>import('./pages/MapView'));
const CityTransition = lazy(()=>import('./components/CityTransition'));
const AuthPage = lazy(()=>import('./pages/AuthPage'));
const PetitionPage = lazy(()=>import('./pages/PetitionPage'));
const AdminDashboard = lazy(()=>import('./pages/AdminDashboard'));
const Landing = lazy(()=>import('./pages/Landing'));

export type Page = 'entry'|'auth'|'petition'|'admin'|'landing'|'transition'|'map';
type Session={token:string;user:any;role:'admin'|'user'};
type Route={page:Page;id?:string;name?:string};
function locationRoute():Route {
  const params=new URLSearchParams(location.search);
  const id=params.get('city');
  if(id && !/[/?#]/.test(id) && id!=='.' && id!=='..')return {page:'transition',id,name:history.state?.cityName||id.replace(/_/g,' ')};
  const page=params.get('page');
  return {page:page==='admin'||page==='petition'||page==='auth'||page==='landing'?page:'entry'};
}
function clearSession(){
  for(const key of ['resilio_token','resilio_user','resilio_admin_token'])localStorage.removeItem(key);
  invalidateCityCache();
}
export default function App() {
  useEffect(installClickMotion,[]);
  const [route,setRoute]=useState<Route>(locationRoute);
  const [auth,setAuth]=useState<Session|null>(null);
  const [payload,setPayload]=useState<CityTransitionReadyPayload|null>(null);
  const [restoring,setRestoring]=useState(true);
  useEffect(()=>{

    let mounted=true;
    const cleanup=initProductionPrewarm();
    const controller=new AbortController();
    const token=localStorage.getItem('resilio_admin_token')||localStorage.getItem('resilio_token');
    const pop=()=>{setPayload(null);setRoute(locationRoute())};
    window.addEventListener('popstate',pop);
    if(!token)setRestoring(false);
    else {
      const timer=setTimeout(()=>controller.abort(),7500);
      fetch(API+'/auth/me',{headers:{Authorization:'Bearer '+token},signal:controller.signal})
        .then(async res=>{
          if(res.status===401 && !controller.signal.aborted){clearSession();return}
          if(!res.ok)return;
          const data=await res.json();
          if(controller.signal.aborted||!data.success||!data.user)return;
          const role=data.user.role==='admin'?'admin':'user';
          let user=data.user;
          if(role==='user')try{const profile=JSON.parse(localStorage.getItem('resilio_user')||'null');if(profile?.email===user.email)user={...profile,...user}}catch{/* use verified profile */}
          setAuth({token,user,role});
        }).catch(()=>{}).finally(()=>{clearTimeout(timer);if(mounted)setRestoring(false)});
    }

    return ()=>{mounted=false;controller.abort();cleanup();window.removeEventListener('popstate',pop)};
  },[]);
  function go(page:Page,id?:string,name?:string,replace=false){
    const url=new URL(location.href);
    url.searchParams.delete('page');url.searchParams.delete('city');
    if(id)url.searchParams.set('city',id);
    else if(page!=='entry')url.searchParams.set('page',page);
    history[replace?'replaceState':'pushState']({cityName:name,from:route.page},'',url);
    setPayload(null);setRoute({page,id,name});
  }
  function signedIn(token:string,user:any,role:Session['role']){
    clearSession();
    localStorage.setItem(role==='admin'?'resilio_admin_token':'resilio_token',token);
    if(role==='user')localStorage.setItem('resilio_user',JSON.stringify(user));
    setAuth({token,user,role});
    go(role==='admin'?'admin':'landing',undefined,undefined,true);
  }
  function logout(){clearSession();setAuth(null);go('entry',undefined,undefined,true)}
  const select=(id:string,name:string)=>go('transition',id,name);
  const directory=()=>go(auth?.role==='admin'?'admin':'landing');
  const home=()=>go('entry');
  const petition=()=>go('petition');
  const loading=<div className="road-wait" role="status">Opening workspace…</div>;
  const {page,id,name}=route;
  function screen(){
    if(restoring && page!=='entry')return loading;
    if(page==='petition')return <PetitionPage onBack={history.state?.from==='landing'?directory:home} prefilledFromUser={auth?.role==='user'?auth.user:null}/>;
    if(page==='admin' && auth?.role==='admin')return <AdminDashboard token={auth.token} onLogout={logout} onGoToCity={select}/>;
    if(page==='auth'||page==='admin')return <AuthPage onBack={home} onSuccess={signedIn}/>;
    if(page==='landing')return <Landing onSelectCity={select} onHome={home} signedIn={!!auth} onLogout={logout} onSignIn={()=>go('auth')} onPetition={petition}/>;
    if(page==='transition' && id && name)return <CityTransition key={id} cityId={id} cityName={name} onCancel={directory} onReady={data=>{
      setPayload(data);setRoute({page:'map',id:data.cityId,name:data.cityName});
    }}/>;
    if(page==='map' && id && name)return <ResilioErrorBoundary scope="MAP_VIEW" cityName={name} onRetry={()=>select(id,name)} onReturnToCities={directory}>
      <MapView key={id} cityId={id} cityName={name} preloadedData={payload} onSwitchCity={select} onBack={directory}/>
    </ResilioErrorBoundary>;
    return <EntryPage signedIn={!!auth} onVisitWebsite={()=>go('landing')} onSelectCity={select} onSignIn={()=>auth?directory():go('auth')} onFilePetition={petition}/>;
  }
  return <Suspense fallback={loading}><div className="route-frame" data-page={page} key={page}><div aria-hidden="true" className="lane-change"><i/><i/><i/></div>{screen()}</div></Suspense>;
}
