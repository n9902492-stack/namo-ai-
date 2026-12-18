import { Platform } from 'react-native';
import * as SecureStore from 'expo-secure-store';
import * as Notifications from 'expo-notifications';
import { ExpoSpeechRecognitionModule, useSpeechRecognitionEvent } from 'expo-speech-recognition';
import { useRef, useState } from 'react';

const defaultBase = process.env.EXPO_PUBLIC_API_URL || (Platform.OS === 'android' ? 'http://10.0.2.2:4100' : 'http://localhost:4100');
let base = defaultBase;
export const endpoint = {
  current: () => base,
  async load() {
    const saved = Platform.OS==='web' ? localStorage.getItem('nemo-endpoint') : await SecureStore.getItemAsync('nemo-endpoint');
    base = saved || defaultBase;
  },
  async save(value) {
    let url;
    try { url = new URL(value.trim()); } catch { throw new Error('Enter a full server URL.'); }
    const local = /^(localhost|127\.0\.0\.1|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})$/.test(url.hostname);
    if (!(url.protocol==='https:' || (url.protocol==='http:' && local)) || url.username || url.password || url.pathname!=='/' || url.search || url.hash) {
      throw new Error('Enter an HTTPS server URL or a local development address.');
    }
    const origin=url.origin;
    const health=await fetch(origin+'/health').then(r=>r.ok?r.json():null).catch(()=>null);
    if (!health?.ok) throw new Error('No Nemo API responded at that address.');
    if (Platform.OS==='web') localStorage.setItem('nemo-endpoint',origin);
    else await SecureStore.setItemAsync('nemo-endpoint',origin);
    base=origin;
  },
};
export const session = {
  get: () => Platform.OS==='web' ? Promise.resolve(localStorage.getItem('nemo-session')) : SecureStore.getItemAsync('nemo-session'),
  set: token => Platform.OS==='web' ? Promise.resolve(token ? localStorage.setItem('nemo-session',token) : localStorage.removeItem('nemo-session')) : token ? SecureStore.setItemAsync('nemo-session',token) : SecureStore.deleteItemAsync('nemo-session'),
};
export async function api(path,{method='GET',token,body}={}) {
  const form = body instanceof FormData;
  const response = await fetch(base+path,{method,headers:{...(token&&{Authorization:'Bearer '+token}),...(body&&!form&&{'Content-Type':'application/json'})},body:body?(form?body:JSON.stringify(body)):undefined}).catch(()=>{throw new Error('Nemo could not connect. Check the API address and try again.');});
  const data = await response.json().catch(()=>({}));
  if (!response.ok) {
    const error = new Error(data.error||'Something went wrong. Try again.');
    error.status = response.status;
    throw error;
  }
  return data;
}

export function useVoice(onText,onError) {
  const [listening,setListening] = useState(false);
  const browser = useRef(null);
  const receiver = useRef(onText);
  receiver.current = onText;
  useSpeechRecognitionEvent('result', e => {
    const result = e.results?.[0]?.transcript;
    if (e.isFinal && result) receiver.current(result);
  });
  useSpeechRecognitionEvent('end',()=>setListening(false));
  useSpeechRecognitionEvent('error',()=>{setListening(false);onError('Voice input failed. You can type instead.');});
  return [listening,async()=>{
    if (listening) {
      if (Platform.OS==='web') browser.current?.stop();
      else ExpoSpeechRecognitionModule.stop();
      return;
    }
    try {
      if (Platform.OS==='web') {
        const Recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
        if (!Recognition) throw new Error('Voice input is unavailable in this browser.');
        const recognition=new Recognition();
        browser.current=recognition;
        recognition.lang='en-IN';
        recognition.onresult=e=>receiver.current(e.results[0][0].transcript);
        recognition.onerror=()=>onError('Microphone or speech service unavailable. You can type instead.');
        recognition.onend=()=>setListening(false);
        recognition.start();
      } else {
        const permission=await ExpoSpeechRecognitionModule.requestPermissionsAsync();
        if (!permission.granted) throw new Error('Allow microphone and speech permissions to dictate.');
        ExpoSpeechRecognitionModule.start({lang:'en-IN',interimResults:false});
      }
      setListening(true);
    } catch(e) {setListening(false);onError(e.message);}
  }];
}

const schedules = {
  Budget:{day:1,hour:9,minute:0,tab:'Plan',title:'Plan your month',body:'Take a moment to review your budget.'},
  Savings:{day:15,hour:18,minute:0,tab:'Plan',title:'Check in on your savings',body:'See how close you are to your next goal.'},
  Summary:{day:28,hour:18,minute:0,tab:'Home',title:'Your month with Nemo',body:'Open your dashboard to review this month’s income and spending.'},
};
if (Platform.OS!=='web') Notifications.setNotificationHandler({handleNotification: async()=>({shouldShowBanner:true,shouldShowList:true,shouldPlaySound:false,shouldSetBadge:false})});
export function watchReminders(onTab) {
  if (Platform.OS==='web') return ()=>{};
  let alive=true;
  const open = response => {
    const tab=response?.notification.request.content.data.tab;
    if (alive && ['Plan','Home'].includes(tab)) onTab(tab);
  };
  const sub=Notifications.addNotificationResponseReceivedListener(open);
  Notifications.getLastNotificationResponseAsync().then(response=>{
    if (response) {
      open(response);
      Notifications.clearLastNotificationResponseAsync().catch(()=>{});
    }
  }).catch(()=>{});
  return ()=>{alive=false;sub.remove();};
}
export async function reminders(prefs, request=false) {
  if (Platform.OS==='web') return;
  if (Platform.OS==='android') await Notifications.setNotificationChannelAsync('nemo',{name:'Nemo reminders',importance:Notifications.AndroidImportance.DEFAULT});
  let permission=await Notifications.getPermissionsAsync();
  if (request&&!permission.granted) permission=await Notifications.requestPermissionsAsync();
  await Notifications.cancelAllScheduledNotificationsAsync();
  if (!permission.granted) {
    if (request) throw new Error('Enable notifications in device settings to receive reminders.');
    return;
  }
  for (const [name,schedule] of Object.entries(schedules)) {
    if (!prefs[name]) continue;
    const {tab,title,body,day,hour,minute}=schedule;
    await Notifications.scheduleNotificationAsync({content:{title,body,data:{tab}},trigger:{type:Notifications.SchedulableTriggerInputTypes.MONTHLY,day,hour,minute,channelId:'nemo'}});
  }
}
export async function spendingAlert() {
  if (Platform.OS==='web'||!(await Notifications.getPermissionsAsync()).granted) return;
  await Notifications.scheduleNotificationAsync({content:{title:'Monthly budget reached',body:'Review your recorded spending in Nemo.',data:{tab:'Plan'}},trigger:null});
}
