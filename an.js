(()=>{var Re=()=>{};var Ne=function(e){let t=[],n=0;for(let r=0;r<e.length;r++){let i=e.charCodeAt(r);i<128?t[n++]=i:i<2048?(t[n++]=i>>6|192,t[n++]=i&63|128):(i&64512)===55296&&r+1<e.length&&(e.charCodeAt(r+1)&64512)===56320?(i=65536+((i&1023)<<10)+(e.charCodeAt(++r)&1023),t[n++]=i>>18|240,t[n++]=i>>12&63|128,t[n++]=i>>6&63|128,t[n++]=i&63|128):(t[n++]=i>>12|224,t[n++]=i>>6&63|128,t[n++]=i&63|128)}return t},Mt=function(e){let t=[],n=0,r=0;for(;n<e.length;){let i=e[n++];if(i<128)t[r++]=String.fromCharCode(i);else if(i>191&&i<224){let s=e[n++];t[r++]=String.fromCharCode((i&31)<<6|s&63)}else if(i>239&&i<365){let s=e[n++],o=e[n++],a=e[n++],c=((i&7)<<18|(s&63)<<12|(o&63)<<6|a&63)-65536;t[r++]=String.fromCharCode(55296+(c>>10)),t[r++]=String.fromCharCode(56320+(c&1023))}else{let s=e[n++],o=e[n++];t[r++]=String.fromCharCode((i&15)<<12|(s&63)<<6|o&63)}}return t.join("")},Be={byteToCharMap_:null,charToByteMap_:null,byteToCharMapWebSafe_:null,charToByteMapWebSafe_:null,ENCODED_VALS_BASE:"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789",get ENCODED_VALS(){return this.ENCODED_VALS_BASE+"+/="},get ENCODED_VALS_WEBSAFE(){return this.ENCODED_VALS_BASE+"-_."},HAS_NATIVE_SUPPORT:typeof atob=="function",encodeByteArray(e,t){if(!Array.isArray(e))throw Error("encodeByteArray takes an array as a parameter");this.init_();let n=t?this.byteToCharMapWebSafe_:this.byteToCharMap_,r=[];for(let i=0;i<e.length;i+=3){let s=e[i],o=i+1<e.length,a=o?e[i+1]:0,c=i+2<e.length,l=c?e[i+2]:0,d=s>>2,m=(s&3)<<4|a>>4,h=(a&15)<<2|l>>6,B=l&63;c||(B=64,o||(h=64)),r.push(n[d],n[m],n[h],n[B])}return r.join("")},encodeString(e,t){return this.HAS_NATIVE_SUPPORT&&!t?btoa(e):this.encodeByteArray(Ne(e),t)},decodeString(e,t){return this.HAS_NATIVE_SUPPORT&&!t?atob(e):Mt(this.decodeStringToByteArray(e,t))},decodeStringToByteArray(e,t){this.init_();let n=t?this.charToByteMapWebSafe_:this.charToByteMap_,r=[];for(let i=0;i<e.length;){let s=n[e.charAt(i++)],a=i<e.length?n[e.charAt(i)]:0;++i;let l=i<e.length?n[e.charAt(i)]:64;++i;let m=i<e.length?n[e.charAt(i)]:64;if(++i,s==null||a==null||l==null||m==null)throw new J;let h=s<<2|a>>4;if(r.push(h),l!==64){let B=a<<4&240|l>>2;if(r.push(B),m!==64){let Bt=l<<6&192|m;r.push(Bt)}}}return r},init_(){if(!this.byteToCharMap_){this.byteToCharMap_={},this.charToByteMap_={},this.byteToCharMapWebSafe_={},this.charToByteMapWebSafe_={};for(let e=0;e<this.ENCODED_VALS.length;e++)this.byteToCharMap_[e]=this.ENCODED_VALS.charAt(e),this.charToByteMap_[this.byteToCharMap_[e]]=e,this.byteToCharMapWebSafe_[e]=this.ENCODED_VALS_WEBSAFE.charAt(e),this.charToByteMapWebSafe_[this.byteToCharMapWebSafe_[e]]=e,e>=this.ENCODED_VALS_BASE.length&&(this.charToByteMap_[this.ENCODED_VALS_WEBSAFE.charAt(e)]=e,this.charToByteMapWebSafe_[this.ENCODED_VALS.charAt(e)]=e)}}},J=class extends Error{constructor(){super(...arguments),this.name="DecodeBase64StringError"}},Lt=function(e){let t=Ne(e);return Be.encodeByteArray(t,!0)},Y=function(e){return Lt(e).replace(/\./g,"")},Me=function(e){try{return Be.decodeString(e,!0)}catch(t){console.error("base64Decode failed: ",t)}return null};function $t(){if(typeof self<"u")return self;if(typeof window<"u")return window;if(typeof global<"u")return global;throw new Error("Unable to locate global object.")}var Ft=()=>$t().__FIREBASE_DEFAULTS__,Ht=()=>{if(typeof process>"u"||typeof process.env>"u")return;let e=process.env.__FIREBASE_DEFAULTS__;if(e)return JSON.parse(e)},jt=/^(?:(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*localhost|127\.0\.0\.1|\[::1\]|::1)$/i,zt=/^(?:(?:[a-z0-9](?:[a-z0-9-]*[a-z0-9])?\.)*localhost|127\.0\.0\.1|\[::1\]):(\d{1,5})$/i,xe=new Set;function K(e){xe.has(e)||(xe.add(e),console.warn(`[@firebase/util] ${e}`))}function Vt(e){if(typeof e!="string")return!1;let t=zt.exec(e);if(!t)return!1;let n=Number(t[1]);return n>=1&&n<=65535}function Ut(e){if(!e||typeof e!="object"||Array.isArray(e))return;let t=e;if("forceEnvironment"in t&&(K("Ignoring `forceEnvironment` in the __FIREBASE_DEFAULTS__ cookie."),delete t.forceEnvironment),"emulatorHosts"in t){let n=typeof location<"u"&&location?location.hostname:document.location?.hostname;if(!n||!jt.test(n))K(`Ignoring \`emulatorHosts\` in the __FIREBASE_DEFAULTS__ cookie because '${n||"unknown"}' is not a loopback address, so the SDK will connect to production services. Call connect*Emulator() to use the emulators here.`),delete t.emulatorHosts;else if(!t.emulatorHosts||typeof t.emulatorHosts!="object"||Array.isArray(t.emulatorHosts))delete t.emulatorHosts;else{for(let r of Object.keys(t.emulatorHosts)){let i=t.emulatorHosts[r];Vt(i)||(K(`Ignoring \`emulatorHosts.${r}\` in the __FIREBASE_DEFAULTS__ cookie because '${String(i)}' is not a loopback host, so '${r}' will connect to production. Call connect*Emulator() to use an emulator on another host.`),delete t.emulatorHosts[r])}Object.keys(t.emulatorHosts).length===0&&delete t.emulatorHosts}}return Object.keys(t).length>0?t:void 0}var Wt=()=>{if(typeof document>"u")return;let e;try{e=document.cookie.match(/__FIREBASE_DEFAULTS__=([^;]+)/)}catch{return}let t=e&&Me(e[1]);return t?Ut(JSON.parse(t)):void 0},qt=()=>{try{return Re()||Ft()||Ht()||Wt()}catch(e){console.info(`Unable to get __FIREBASE_DEFAULTS__ due to: ${e}`);return}};var X=()=>qt()?.config;var M=class{constructor(){this.reject=()=>{},this.resolve=()=>{},this.promise=new Promise((t,n)=>{this.resolve=t,this.reject=n})}wrapCallback(t){return(n,r)=>{n?this.reject(n):this.resolve(r),typeof t=="function"&&(this.promise.catch(()=>{}),t.length===1?t(n):t(n,r))}}};function Le(){let e=typeof chrome=="object"?chrome.runtime:typeof browser=="object"?browser.runtime:void 0;return typeof e=="object"&&e.id!==void 0}function L(){try{return typeof indexedDB=="object"}catch{return!1}}function $(){return new Promise((e,t)=>{try{let n=!0,r="validate-browser-context-for-indexeddb-analytics-module",i=self.indexedDB.open(r);i.onsuccess=()=>{i.result.close(),n||self.indexedDB.deleteDatabase(r),e(!0)},i.onupgradeneeded=()=>{n=!1},i.onerror=()=>{t(i.error?.message||"")}}catch(n){t(n)}})}function $e(){return!(typeof navigator>"u"||!navigator.cookieEnabled)}var Gt="FirebaseError",b=class e extends Error{constructor(t,n,r){super(n),this.code=t,this.customData=r,this.name=Gt,Object.setPrototypeOf(this,e.prototype),Error.captureStackTrace&&Error.captureStackTrace(this,E.prototype.create)}},E=class{constructor(t,n,r){this.service=t,this.serviceName=n,this.errors=r}create(t,...n){let r=n[0]||{},i=`${this.service}/${t}`,s=this.errors[t],o=s?Kt(s,r):"Error",a=`${this.serviceName}: ${o} (${i}).`;return new b(i,a,r)}};function Kt(e,t){try{let n=0,r="";for(;n<e.length;){let i=e.indexOf("{$",n);if(i===-1){r+=e.substring(n);break}let s=e.indexOf("}",i+2);if(s===-1){r+=e.substring(n);break}let o=e.substring(i+2,s),a=t[o];r+=e.substring(n,i)+(a!=null?String(a):`<${o}?>`),n=s+1}return r}catch{return e}}function O(e,t){if(e===t)return!0;let n=Object.keys(e),r=Object.keys(t);for(let i of n){if(!r.includes(i))return!1;let s=e[i],o=t[i];if(Pe(s)&&Pe(o)){if(!O(s,o))return!1}else if(s!==o)return!1}for(let i of r)if(!n.includes(i))return!1;return!0}function Pe(e){return e!==null&&typeof e=="object"}var Jt=1e3,Yt=2,Xt=14400*1e3,Qt=.5;function Q(e,t=Jt,n=Yt){let r=t*Math.pow(n,e),i=Math.round(Qt*r*(Math.random()-.5)*2);return Math.min(Xt,r+i)}function P(e){return e&&e._delegate?e._delegate:e}var p=class{constructor(t,n,r){this.name=t,this.instanceFactory=n,this.type=r,this.multipleInstances=!1,this.serviceProps={},this.instantiationMode="LAZY",this.onInstanceCreated=null}setInstantiationMode(t){return this.instantiationMode=t,this}setMultipleInstances(t){return this.multipleInstances=t,this}setServiceProps(t){return this.serviceProps=t,this}setInstanceCreatedCallback(t){return this.onInstanceCreated=t,this}};var S="[DEFAULT]";var Z=class{constructor(t,n){this.name=t,this.container=n,this.component=null,this.instances=new Map,this.instancesDeferred=new Map,this.instancesOptions=new Map,this.onInitCallbacks=new Map}get(t){let n=this.normalizeInstanceIdentifier(t);if(!this.instancesDeferred.has(n)){let r=new M;if(this.instancesDeferred.set(n,r),this.isInitialized(n)||this.shouldAutoInitialize())try{let i=this.getOrInitializeService({instanceIdentifier:n});i&&r.resolve(i)}catch{}}return this.instancesDeferred.get(n).promise}getImmediate(t){let n=this.normalizeInstanceIdentifier(t?.identifier),r=t?.optional??!1;if(this.isInitialized(n)||this.shouldAutoInitialize())try{return this.getOrInitializeService({instanceIdentifier:n})}catch(i){if(r)return null;throw i}else{if(r)return null;throw Error(`Service ${this.name} is not available`)}}getComponent(){return this.component}setComponent(t){if(t.name!==this.name)throw Error(`Mismatching Component ${t.name} for Provider ${this.name}.`);if(this.component)throw Error(`Component for ${this.name} has already been provided`);if(this.component=t,!!this.shouldAutoInitialize()){if(en(t))try{this.getOrInitializeService({instanceIdentifier:S})}catch{}for(let[n,r]of this.instancesDeferred.entries()){let i=this.normalizeInstanceIdentifier(n);try{let s=this.getOrInitializeService({instanceIdentifier:i});r.resolve(s)}catch{}}}}clearInstance(t=S){this.instancesDeferred.delete(t),this.instancesOptions.delete(t),this.instances.delete(t)}async delete(){let t=Array.from(this.instances.values());await Promise.all([...t.filter(n=>"INTERNAL"in n).map(n=>n.INTERNAL.delete()),...t.filter(n=>"_delete"in n).map(n=>n._delete())])}isComponentSet(){return this.component!=null}isInitialized(t=S){return this.instances.has(t)}getOptions(t=S){return this.instancesOptions.get(t)||{}}initialize(t={}){let{options:n={}}=t,r=this.normalizeInstanceIdentifier(t.instanceIdentifier);if(this.isInitialized(r))throw Error(`${this.name}(${r}) has already been initialized`);if(!this.isComponentSet())throw Error(`Component ${this.name} has not been registered yet`);let i=this.getOrInitializeService({instanceIdentifier:r,options:n});for(let[s,o]of this.instancesDeferred.entries()){let a=this.normalizeInstanceIdentifier(s);r===a&&o.resolve(i)}return i}onInit(t,n){let r=this.normalizeInstanceIdentifier(n),i=this.onInitCallbacks.get(r)??new Set;i.add(t),this.onInitCallbacks.set(r,i);let s=this.instances.get(r);return s&&t(s,r),()=>{i.delete(t)}}invokeOnInitCallbacks(t,n){let r=this.onInitCallbacks.get(n);if(r)for(let i of r)try{i(t,n)}catch{}}getOrInitializeService({instanceIdentifier:t,options:n={}}){let r=this.instances.get(t);if(!r&&this.component&&(r=this.component.instanceFactory(this.container,{instanceIdentifier:Zt(t),options:n}),this.instances.set(t,r),this.instancesOptions.set(t,n),this.invokeOnInitCallbacks(r,t),this.component.onInstanceCreated))try{this.component.onInstanceCreated(this.container,t,r)}catch{}return r||null}normalizeInstanceIdentifier(t=S){return this.component?this.component.multipleInstances?t:S:t}shouldAutoInitialize(){return!!this.component&&this.component.instantiationMode!=="EXPLICIT"}};function Zt(e){return e===S?void 0:e}function en(e){return e.instantiationMode==="EAGER"}var F=class{constructor(t){this.name=t,this.providers=new Map}addComponent(t){let n=this.getProvider(t.name);if(n.isComponentSet())throw new Error(`Component ${t.name} has already been registered with ${this.name}`);n.setComponent(t)}addOrOverwriteComponent(t){this.getProvider(t.name).isComponentSet()&&this.providers.delete(t.name),this.addComponent(t)}getProvider(t){if(this.providers.has(t))return this.providers.get(t);let n=new Z(t,this);return this.providers.set(t,n),n}getProviders(){return Array.from(this.providers.values())}};var Fe;(function(e){e.LAZY="LAZY",e.EAGER="EAGER",e.EXPLICIT="EXPLICIT"})(Fe||(Fe={}));var He;(function(e){e.PUBLIC="PUBLIC",e.PRIVATE="PRIVATE",e.VERSION="VERSION"})(He||(He={}));var tn=[],f;(function(e){e[e.DEBUG=0]="DEBUG",e[e.VERBOSE=1]="VERBOSE",e[e.INFO=2]="INFO",e[e.WARN=3]="WARN",e[e.ERROR=4]="ERROR",e[e.SILENT=5]="SILENT"})(f||(f={}));var nn={debug:f.DEBUG,verbose:f.VERBOSE,info:f.INFO,warn:f.WARN,error:f.ERROR,silent:f.SILENT},rn=f.INFO,sn={[f.DEBUG]:"log",[f.VERBOSE]:"log",[f.INFO]:"info",[f.WARN]:"warn",[f.ERROR]:"error"},on=(e,t,...n)=>{if(t<e.logLevel)return;let r=new Date().toISOString(),i=sn[t];if(i)console[i](`[${r}]  ${e.name}:`,...n);else throw new Error(`Attempted to log a message with an invalid logType (value: ${t})`)},k=class{constructor(t){this.name=t,this._logLevel=rn,this._logHandler=on,this._userLogHandler=null,tn.push(this)}get logLevel(){return this._logLevel}set logLevel(t){if(!(t in f))throw new TypeError(`Invalid value "${t}" assigned to \`logLevel\``);this._logLevel=t}setLogLevel(t){this._logLevel=typeof t=="string"?nn[t]:t}get logHandler(){return this._logHandler}set logHandler(t){if(typeof t!="function")throw new TypeError("Value assigned to `logHandler` must be a function");this._logHandler=t}get userLogHandler(){return this._userLogHandler}set userLogHandler(t){this._userLogHandler=t}debug(...t){this._userLogHandler&&this._userLogHandler(this,f.DEBUG,...t),this._logHandler(this,f.DEBUG,...t)}log(...t){this._userLogHandler&&this._userLogHandler(this,f.VERBOSE,...t),this._logHandler(this,f.VERBOSE,...t)}info(...t){this._userLogHandler&&this._userLogHandler(this,f.INFO,...t),this._logHandler(this,f.INFO,...t)}warn(...t){this._userLogHandler&&this._userLogHandler(this,f.WARN,...t),this._logHandler(this,f.WARN,...t)}error(...t){this._userLogHandler&&this._userLogHandler(this,f.ERROR,...t),this._logHandler(this,f.ERROR,...t)}};var an=(e,t)=>t.some(n=>e instanceof n),je,ze;function cn(){return je||(je=[IDBDatabase,IDBObjectStore,IDBIndex,IDBCursor,IDBTransaction])}function ln(){return ze||(ze=[IDBCursor.prototype.advance,IDBCursor.prototype.continue,IDBCursor.prototype.continuePrimaryKey])}var Ve=new WeakMap,te=new WeakMap,Ue=new WeakMap,ee=new WeakMap,re=new WeakMap;function fn(e){let t=new Promise((n,r)=>{let i=()=>{e.removeEventListener("success",s),e.removeEventListener("error",o)},s=()=>{n(w(e.result)),i()},o=()=>{r(e.error),i()};e.addEventListener("success",s),e.addEventListener("error",o)});return t.then(n=>{n instanceof IDBCursor&&Ve.set(n,e)}).catch(()=>{}),re.set(t,e),t}function un(e){if(te.has(e))return;let t=new Promise((n,r)=>{let i=()=>{e.removeEventListener("complete",s),e.removeEventListener("error",o),e.removeEventListener("abort",o)},s=()=>{n(),i()},o=()=>{r(e.error||new DOMException("AbortError","AbortError")),i()};e.addEventListener("complete",s),e.addEventListener("error",o),e.addEventListener("abort",o)});te.set(e,t)}var ne={get(e,t,n){if(e instanceof IDBTransaction){if(t==="done")return te.get(e);if(t==="objectStoreNames")return e.objectStoreNames||Ue.get(e);if(t==="store")return n.objectStoreNames[1]?void 0:n.objectStore(n.objectStoreNames[0])}return w(e[t])},set(e,t,n){return e[t]=n,!0},has(e,t){return e instanceof IDBTransaction&&(t==="done"||t==="store")?!0:t in e}};function We(e){ne=e(ne)}function dn(e){return e===IDBDatabase.prototype.transaction&&!("objectStoreNames"in IDBTransaction.prototype)?function(t,...n){let r=e.call(H(this),t,...n);return Ue.set(r,t.sort?t.sort():[t]),w(r)}:ln().includes(e)?function(...t){return e.apply(H(this),t),w(Ve.get(this))}:function(...t){return w(e.apply(H(this),t))}}function hn(e){return typeof e=="function"?dn(e):(e instanceof IDBTransaction&&un(e),an(e,cn())?new Proxy(e,ne):e)}function w(e){if(e instanceof IDBRequest)return fn(e);if(ee.has(e))return ee.get(e);let t=hn(e);return t!==e&&(ee.set(e,t),re.set(t,e)),t}var H=e=>re.get(e);function j(e,t,{blocked:n,upgrade:r,blocking:i,terminated:s}={}){let o=indexedDB.open(e,t),a=w(o);return r&&o.addEventListener("upgradeneeded",c=>{r(w(o.result),c.oldVersion,c.newVersion,w(o.transaction),c)}),n&&o.addEventListener("blocked",c=>n(c.oldVersion,c.newVersion,c)),a.then(c=>{s&&c.addEventListener("close",()=>s()),i&&c.addEventListener("versionchange",l=>i(l.oldVersion,l.newVersion,l))}).catch(()=>{}),a}var pn=["get","getKey","getAll","getAllKeys","count"],mn=["put","add","delete","clear"],ie=new Map;function qe(e,t){if(!(e instanceof IDBDatabase&&!(t in e)&&typeof t=="string"))return;if(ie.get(t))return ie.get(t);let n=t.replace(/FromIndex$/,""),r=t!==n,i=mn.includes(n);if(!(n in(r?IDBIndex:IDBObjectStore).prototype)||!(i||pn.includes(n)))return;let s=async function(o,...a){let c=this.transaction(o,i?"readwrite":"readonly"),l=c.store;return r&&(l=l.index(a.shift())),(await Promise.all([l[n](...a),i&&c.done]))[0]};return ie.set(t,s),s}We(e=>({...e,get:(t,n,r)=>qe(t,n)||e.get(t,n,r),has:(t,n)=>!!qe(t,n)||e.has(t,n)}));var oe=class{constructor(t){this.container=t}getPlatformInfoString(){return this.container.getProviders().map(n=>{if(gn(n)){let r=n.getImmediate();return`${r.library}/${r.version}`}else return null}).filter(n=>n).join(" ")}};function gn(e){return e.getComponent()?.type==="VERSION"}var ae="@firebase/app",Ge="0.16.8";var I=new k("@firebase/app"),bn="@firebase/app-compat",yn="@firebase/analytics-compat",wn="@firebase/analytics",In="@firebase/app-check-compat",En="@firebase/app-check",_n="@firebase/auth",An="@firebase/auth-compat",Sn="@firebase/crashlytics",vn="@firebase/database",Cn="@firebase/data-connect",Dn="@firebase/database-compat",Tn="@firebase/functions",On="@firebase/functions-compat",kn="@firebase/installations",Rn="@firebase/installations-compat",xn="@firebase/messaging",Pn="@firebase/messaging-compat",Nn="@firebase/performance",Bn="@firebase/performance-compat",Mn="@firebase/remote-config",Ln="@firebase/remote-config-compat",$n="@firebase/storage",Fn="@firebase/storage-compat",Hn="@firebase/firestore",jn="@firebase/ai",zn="@firebase/firestore-compat",Vn="firebase";var ce="[DEFAULT]",Un={[ae]:"fire-core",[bn]:"fire-core-compat",[wn]:"fire-analytics",[yn]:"fire-analytics-compat",[En]:"fire-app-check",[In]:"fire-app-check-compat",[_n]:"fire-auth",[An]:"fire-auth-compat",[Sn]:"fire-cls",[vn]:"fire-rtdb",[Cn]:"fire-data-connect",[Dn]:"fire-rtdb-compat",[Tn]:"fire-fn",[On]:"fire-fn-compat",[kn]:"fire-iid",[Rn]:"fire-iid-compat",[xn]:"fire-fcm",[Pn]:"fire-fcm-compat",[Nn]:"fire-perf",[Bn]:"fire-perf-compat",[Mn]:"fire-rc",[Ln]:"fire-rc-compat",[$n]:"fire-gcs",[Fn]:"fire-gcs-compat",[Hn]:"fire-fst",[zn]:"fire-fst-compat",[jn]:"fire-vertex","fire-js":"fire-js",[Vn]:"fire-js-all"};var V=new Map,Wn=new Map,le=new Map;function Ke(e,t){try{e.container.addComponent(t)}catch(n){I.debug(`Component ${t.name} failed to register with FirebaseApp ${e.name}`,n)}}function A(e){let t=e.name;if(le.has(t))return I.debug(`There were multiple attempts to register component ${t}.`),!1;le.set(t,e);for(let n of V.values())Ke(n,e);for(let n of Wn.values())Ke(n,e);return!0}function R(e,t){let n=e.container.getProvider("heartbeat").getImmediate({optional:!0});return n&&n.triggerHeartbeat(),e.container.getProvider(t)}var qn={"no-app":"No Firebase App '{$appName}' has been created - call initializeApp() first","bad-app-name":"Illegal App name: '{$appName}'","duplicate-app":"Firebase App named '{$appName}' already exists with different {$mismatchedParam}. Existing: '{$oldValue}'. New: '{$newValue}'.","app-deleted":"Firebase App named '{$appName}' already deleted","server-app-deleted":"Firebase Server App has been deleted","no-options":"Need to provide options, when not being deployed to hosting via source.","invalid-app-argument":"firebase.{$appName}() takes either no argument or a Firebase App instance.","invalid-log-argument":"First argument to `onLog` must be null or a function.","idb-open":"Error thrown when opening IndexedDB. Original error: {$originalErrorMessage}.","idb-get":"Error thrown when reading from IndexedDB. Original error: {$originalErrorMessage}.","idb-set":"Error thrown when writing to IndexedDB. Original error: {$originalErrorMessage}.","idb-delete":"Error thrown when deleting from IndexedDB. Original error: {$originalErrorMessage}.","finalization-registry-not-supported":"FirebaseServerApp deleteOnDeref field defined but the JS runtime does not support FinalizationRegistry.","invalid-server-app-environment":"FirebaseServerApp is not for use in browser environments."},_=new E("app","Firebase",qn);var fe=class{constructor(t,n,r){this._isDeleted=!1,this._options={...t},this._config={...n},this._name=n.name,this._automaticDataCollectionEnabled=n.automaticDataCollectionEnabled,this._container=r,this.container.addComponent(new p("app",()=>this,"PUBLIC"))}get automaticDataCollectionEnabled(){return this.checkDestroyed(),this._automaticDataCollectionEnabled}set automaticDataCollectionEnabled(t){this.checkDestroyed(),this._automaticDataCollectionEnabled=t}get name(){return this.checkDestroyed(),this._name}get options(){return this.checkDestroyed(),this._options}get config(){return this.checkDestroyed(),this._config}get container(){return this._container}get isDeleted(){return this._isDeleted}set isDeleted(t){this._isDeleted=t}checkDestroyed(){if(this.isDeleted)throw _.create("app-deleted",{appName:this._name})}};function pe(e,t={}){let n=e;typeof t!="object"&&(t={name:t});let r={name:ce,automaticDataCollectionEnabled:!0,...t},i=r.name;if(typeof i!="string"||!i)throw _.create("bad-app-name",{appName:String(i)});if(n||(n=X()),!n)throw _.create("no-options");let s=V.get(i);if(s)if(O(n,s.options)){if(O(r,s.config))return s;throw _.create("duplicate-app",{appName:i,mismatchedParam:"config",oldValue:JSON.stringify(s.config),newValue:JSON.stringify(r)})}else throw _.create("duplicate-app",{appName:i,mismatchedParam:"options",oldValue:JSON.stringify(s.options),newValue:JSON.stringify(n)});let o=new F(i);for(let c of le.values())o.addComponent(c);let a=new fe(n,r,o);return V.set(i,a),a}function me(e=ce){let t=V.get(e);if(!t&&e===ce&&X())return pe();if(!t)throw _.create("no-app",{appName:e});return t}function y(e,t,n){let r=Un[e]??e;n&&(r+=`-${n}`);let i=r.match(/\s|\//),s=t.match(/\s|\//);if(i||s){let o=[`Unable to register library "${r}" with version "${t}":`];i&&o.push(`library name "${r}" contains illegal characters (whitespace or "/")`),i&&s&&o.push("and"),s&&o.push(`version name "${t}" contains illegal characters (whitespace or "/")`),I.warn(o.join(" "));return}A(new p(`${r}-version`,()=>({library:r,version:t}),"VERSION"))}var Gn="firebase-heartbeat-database",Kn=1,N="firebase-heartbeat-store",se=null;function Qe(){return se||(se=j(Gn,Kn,{upgrade:(e,t)=>{switch(t){case 0:try{e.createObjectStore(N)}catch(n){console.warn(n)}}}}).catch(e=>{throw _.create("idb-open",{originalErrorMessage:e.message})})),se}async function Jn(e){try{let n=(await Qe()).transaction(N),r=await n.objectStore(N).get(Ze(e));return await n.done,r}catch(t){if(t instanceof b)I.warn(t.message);else{let n=_.create("idb-get",{originalErrorMessage:t?.message});I.warn(n.message)}}}async function Je(e,t){try{let r=(await Qe()).transaction(N,"readwrite");await r.objectStore(N).put(t,Ze(e)),await r.done}catch(n){if(n instanceof b)I.warn(n.message);else{let r=_.create("idb-set",{originalErrorMessage:n?.message});I.warn(r.message)}}}function Ze(e){return`${e.name}!${e.options.appId}`}var Yn=1024,Xn=30,ue=class{constructor(t){this.container=t,this._heartbeatsCache=null;let n=this.container.getProvider("app").getImmediate();this._storage=new de(n),this._heartbeatsCachePromise=this._storage.read().then(r=>(this._heartbeatsCache=r,r))}async triggerHeartbeat(){try{let n=this.container.getProvider("platform-logger").getImmediate().getPlatformInfoString(),r=Ye();if(this._heartbeatsCache?.heartbeats==null&&(this._heartbeatsCache=await this._heartbeatsCachePromise,this._heartbeatsCache?.heartbeats==null)||this._heartbeatsCache.lastSentHeartbeatDate===r||this._heartbeatsCache.heartbeats.some(i=>i.date===r))return;if(this._heartbeatsCache.heartbeats.push({date:r,agent:n}),this._heartbeatsCache.heartbeats.length>Xn){let i=Zn(this._heartbeatsCache.heartbeats);this._heartbeatsCache.heartbeats.splice(i,1)}return this._storage.overwrite(this._heartbeatsCache)}catch(t){I.warn(t)}}async getHeartbeatsHeader(){try{if(this._heartbeatsCache===null&&await this._heartbeatsCachePromise,this._heartbeatsCache?.heartbeats==null||this._heartbeatsCache.heartbeats.length===0)return"";let t=Ye(),{heartbeatsToSend:n,unsentEntries:r}=Qn(this._heartbeatsCache.heartbeats),i=Y(JSON.stringify({version:2,heartbeats:n}));return this._heartbeatsCache.lastSentHeartbeatDate=t,r.length>0?(this._heartbeatsCache.heartbeats=r,await this._storage.overwrite(this._heartbeatsCache)):(this._heartbeatsCache.heartbeats=[],this._storage.overwrite(this._heartbeatsCache)),i}catch(t){return I.warn(t),""}}};function Ye(){return new Date().toISOString().substring(0,10)}function Qn(e,t=Yn){let n=[],r=e.slice();for(let i of e){let s=n.find(o=>o.agent===i.agent);if(s){if(s.dates.push(i.date),Xe(n)>t){s.dates.pop();break}}else if(n.push({agent:i.agent,dates:[i.date]}),Xe(n)>t){n.pop();break}r=r.slice(1)}return{heartbeatsToSend:n,unsentEntries:r}}var de=class{constructor(t){this.app=t,this._canUseIndexedDBPromise=this.runIndexedDBEnvironmentCheck()}async runIndexedDBEnvironmentCheck(){return L()?$().then(()=>!0).catch(()=>!1):!1}async read(){if(await this._canUseIndexedDBPromise){let n=await Jn(this.app);return n?.heartbeats?n:{heartbeats:[]}}else return{heartbeats:[]}}async overwrite(t){if(await this._canUseIndexedDBPromise){let r=await this.read();return Je(this.app,{lastSentHeartbeatDate:t.lastSentHeartbeatDate??r.lastSentHeartbeatDate,heartbeats:t.heartbeats})}else return}async add(t){if(await this._canUseIndexedDBPromise){let r=await this.read();return Je(this.app,{lastSentHeartbeatDate:t.lastSentHeartbeatDate??r.lastSentHeartbeatDate,heartbeats:[...r.heartbeats,...t.heartbeats]})}else return}};function Xe(e){return Y(JSON.stringify({version:2,heartbeats:e})).length}function Zn(e){if(e.length===0)return-1;let t=0,n=e[0].date;for(let r=1;r<e.length;r++)e[r].date<n&&(n=e[r].date,t=r);return t}function er(e){A(new p("platform-logger",t=>new oe(t),"PRIVATE")),A(new p("heartbeat",t=>new ue(t),"PRIVATE")),y(ae,Ge,e),y(ae,Ge,"esm2020"),y("fire-js","")}var he="firebase-js-sdk-policy",tr=["https://www.googletagmanager.com/gtag/js","https://apis.google.com/js/api.js","https://www.google.com/recaptcha/api.js","https://www.google.com/recaptcha/enterprise.js"],z,et=!1;function tt(e){if(!tr.some(n=>e.startsWith(n)&&(e.length===n.length||e.charAt(n.length)==="?")))throw new TypeError(`Firebase: Refusing to load untrusted script URL: ${e}`);return e}function nr(){if(z===void 0){z=null;let e=typeof window<"u"?window.trustedTypes:void 0;if(e?.createPolicy)try{z=e.createPolicy(he,{createScriptURL:tt})}catch{et=!0}}return z}function nt(e,t){tt(t);let n=nr();if(n){e.src=n.createScriptURL(t);return}try{e.src=t}catch(r){throw et&&I.error(`Unable to load ${t} because this page requires Trusted Types for scripts but does not allow the "${he}" Trusted Types policy. To fix this, add "${he}" to the trusted-types directive of the page's Content-Security-Policy.`),r}}er("");var rr="firebase",ir="13.5.1";y(rr,ir,"app");var st="@firebase/installations",we="0.6.25";var ot=1e4,at=`w:${we}`,ct="FIS_v2",sr="https://firebaseinstallations.googleapis.com/v1",or=3600*1e3,ar="installations",cr="Installations";var lr={"missing-app-config-values":'Missing App configuration value: "{$valueName}"',"not-registered":"Firebase Installation is not registered.","installation-not-found":"Firebase Installation not found.","request-failed":'{$requestName} request failed with error "{$serverCode} {$serverStatus}: {$serverMessage}"',"app-offline":"Could not process request. Application offline.","delete-pending-registration":"Can't delete installation while there is a pending registration request."},C=new E(ar,cr,lr);function lt(e){return e instanceof b&&e.code.includes("request-failed")}function ft({projectId:e}){return`${sr}/projects/${e}/installations`}function ut(e){return{token:e.token,requestStatus:2,expiresIn:ur(e.expiresIn),creationTime:Date.now()}}async function dt(e,t){let r=(await t.json()).error;return C.create("request-failed",{requestName:e,serverCode:r.code,serverMessage:r.message,serverStatus:r.status})}function ht({apiKey:e}){return new Headers({"Content-Type":"application/json",Accept:"application/json","x-goog-api-key":e})}function fr(e,{refreshToken:t}){let n=ht(e);return n.append("Authorization",dr(t)),n}async function pt(e){let t=await e();return t.status>=500&&t.status<600?e():t}function ur(e){return Number(e.replace("s","000"))}function dr(e){return`${ct} ${e}`}async function hr({appConfig:e,heartbeatServiceProvider:t},{fid:n}){let r=ft(e),i=ht(e),s=t.getImmediate({optional:!0});if(s){let l=await s.getHeartbeatsHeader();l&&i.append("x-firebase-client",l)}let o={fid:n,authVersion:ct,appId:e.appId,sdkVersion:at},a={method:"POST",headers:i,body:JSON.stringify(o)},c=await pt(()=>fetch(r,a));if(c.ok){let l=await c.json();return{fid:l.fid||n,registrationStatus:2,refreshToken:l.refreshToken,authToken:ut(l.authToken)}}else throw await dt("Create Installation",c)}function mt(e){return new Promise(t=>{setTimeout(t,e)})}function pr(e){return btoa(String.fromCharCode(...e)).replace(/\+/g,"-").replace(/\//g,"_")}var mr=/^[cdef][\w-]{21}$/,ye="";function gr(){try{let e=new Uint8Array(17);(self.crypto||self.msCrypto).getRandomValues(e),e[0]=112+e[0]%16;let n=br(e);return mr.test(n)?n:ye}catch{return ye}}function br(e){return pr(e).substr(0,22)}function W(e){return`${e.appName}!${e.appId}`}var gt=new Map;function bt(e,t){let n=W(e);yt(n,t),yr(n,t)}function yt(e,t){let n=gt.get(e);if(n)for(let r of n)r(t)}function yr(e,t){let n=wr();n&&n.postMessage({key:e,fid:t}),Ir()}var v=null;function wr(){return!v&&"BroadcastChannel"in self&&(v=new BroadcastChannel("[Firebase] FID Change"),v.onmessage=e=>{yt(e.data.key,e.data.fid)}),v}function Ir(){gt.size===0&&v&&(v.close(),v=null)}var Er="firebase-installations-database",_r=1,D="firebase-installations-store",ge=null;function Ie(){return ge||(ge=j(Er,_r,{upgrade:(e,t)=>{t===0&&e.createObjectStore(D)}})),ge}async function U(e,t){let n=W(e),i=(await Ie()).transaction(D,"readwrite"),s=i.objectStore(D),o=await s.get(n);return await s.put(t,n),await i.done,(!o||o.fid!==t.fid)&&bt(e,t.fid),t}async function wt(e){let t=W(e),r=(await Ie()).transaction(D,"readwrite");await r.objectStore(D).delete(t),await r.done}async function q(e,t){let n=W(e),i=(await Ie()).transaction(D,"readwrite"),s=i.objectStore(D),o=await s.get(n),a=t(o);return a===void 0?await s.delete(n):await s.put(a,n),await i.done,a&&(!o||o.fid!==a.fid)&&bt(e,a.fid),a}async function Ee(e){let t,n=await q(e.appConfig,r=>{let i=Ar(r),s=Sr(e,i);return t=s.registrationPromise,s.installationEntry});return n.fid===ye?{installationEntry:await t}:{installationEntry:n,registrationPromise:t}}function Ar(e){let t=e||{fid:gr(),registrationStatus:0};return It(t)}function Sr(e,t){if(t.registrationStatus===0){if(!navigator.onLine){let i=Promise.reject(C.create("app-offline"));return{installationEntry:t,registrationPromise:i}}let n={fid:t.fid,registrationStatus:1,registrationTime:Date.now()},r=vr(e,n);return{installationEntry:n,registrationPromise:r}}else return t.registrationStatus===1?{installationEntry:t,registrationPromise:Cr(e)}:{installationEntry:t}}async function vr(e,t){try{let n=await hr(e,t);return U(e.appConfig,n)}catch(n){throw lt(n)&&n.customData.serverCode===409?await wt(e.appConfig):await U(e.appConfig,{fid:t.fid,registrationStatus:0}),n}}async function Cr(e){let t=await rt(e.appConfig);for(;t.registrationStatus===1;)await mt(100),t=await rt(e.appConfig);if(t.registrationStatus===0){let{installationEntry:n,registrationPromise:r}=await Ee(e);return r||n}return t}function rt(e){return q(e,t=>{if(!t)throw C.create("installation-not-found");return It(t)})}function It(e){return Dr(e)?{fid:e.fid,registrationStatus:0}:e}function Dr(e){return e.registrationStatus===1&&e.registrationTime+ot<Date.now()}async function Tr({appConfig:e,heartbeatServiceProvider:t},n){let r=Or(e,n),i=fr(e,n),s=t.getImmediate({optional:!0});if(s){let l=await s.getHeartbeatsHeader();l&&i.append("x-firebase-client",l)}let o={installation:{sdkVersion:at,appId:e.appId}},a={method:"POST",headers:i,body:JSON.stringify(o)},c=await pt(()=>fetch(r,a));if(c.ok){let l=await c.json();return ut(l)}else throw await dt("Generate Auth Token",c)}function Or(e,{fid:t}){return`${ft(e)}/${t}/authTokens:generate`}async function _e(e,t=!1){let n,r=await q(e.appConfig,s=>{if(!Et(s))throw C.create("not-registered");let o=s.authToken;if(!t&&xr(o))return s;if(o.requestStatus===1)return n=kr(e,t),s;{if(!navigator.onLine)throw C.create("app-offline");let a=Nr(s);return n=Rr(e,a),a}});return n?await n:r.authToken}async function kr(e,t){let n=await it(e.appConfig);for(;n.authToken.requestStatus===1;)await mt(100),n=await it(e.appConfig);let r=n.authToken;return r.requestStatus===0?_e(e,t):r}function it(e){return q(e,t=>{if(!Et(t))throw C.create("not-registered");let n=t.authToken;return Br(n)?{...t,authToken:{requestStatus:0}}:t})}async function Rr(e,t){try{let n=await Tr(e,t),r={...t,authToken:n};return await U(e.appConfig,r),n}catch(n){if(lt(n)&&(n.customData.serverCode===401||n.customData.serverCode===404))await wt(e.appConfig);else{let r={...t,authToken:{requestStatus:0}};await U(e.appConfig,r)}throw n}}function Et(e){return e!==void 0&&e.registrationStatus===2}function xr(e){return e.requestStatus===2&&!Pr(e)}function Pr(e){let t=Date.now();return t<e.creationTime||e.creationTime+e.expiresIn<t+or}function Nr(e){let t={requestStatus:1,requestTime:Date.now()};return{...e,authToken:t}}function Br(e){return e.requestStatus===1&&e.requestTime+ot<Date.now()}async function Mr(e){let t=e,{installationEntry:n,registrationPromise:r}=await Ee(t);return r?r.catch(console.error):_e(t).catch(console.error),n.fid}async function Lr(e,t=!1){let n=e;return await $r(n),(await _e(n,t)).token}async function $r(e){let{registrationPromise:t}=await Ee(e);t&&await t}function Fr(e){if(!e||!e.options)throw be("App Configuration");if(!e.name)throw be("App Name");let t=["projectId","apiKey","appId"];for(let n of t)if(!e.options[n])throw be(n);return{appName:e.name,projectId:e.options.projectId,apiKey:e.options.apiKey,appId:e.options.appId}}function be(e){return C.create("missing-app-config-values",{valueName:e})}var _t="installations",Hr="installations-internal",jr=e=>{let t=e.getProvider("app").getImmediate(),n=Fr(t),r=R(t,"heartbeat");return{app:t,appConfig:n,heartbeatServiceProvider:r,_delete:()=>Promise.resolve()}},zr=e=>{let t=e.getProvider("app").getImmediate(),n=R(t,_t).getImmediate();return{getId:()=>Mr(n),getToken:i=>Lr(n,i)}};function Vr(){A(new p(_t,jr,"PUBLIC")),A(new p(Hr,zr,"PRIVATE"))}Vr();y(st,we);y(st,we,"esm2020");var G="analytics",Ur="firebase_id",Wr="origin",qr=60*1e3,Gr="https://firebase.googleapis.com/v1alpha/projects/-/apps/{app-id}/webConfig",Ot="https://www.googletagmanager.com/gtag/js";var u=new k("@firebase/analytics");function kt(e){return Promise.all(e.map(t=>t.catch(n=>n)))}function Kr(e,t){let n=document.createElement("script");nt(n,`${Ot}?l=${e}&id=${t}`),n.async=!0,document.head.appendChild(n)}function Jr(e){let t=[];return Array.isArray(window[e])?t=window[e]:window[e]=t,t}async function Yr(e,t,n,r,i,s){let o=r[i];try{if(o)await t[o];else{let c=(await kt(n)).find(l=>l.measurementId===i);c&&await t[c.appId]}}catch(a){u.error(a)}e("config",i,s)}async function Xr(e,t,n,r,i){try{let s=[];if(i&&i.send_to){let o=i.send_to;Array.isArray(o)||(o=[o]);let a=await kt(n);for(let c of o){let l=a.find(m=>m.measurementId===c),d=l&&t[l.appId];if(d)s.push(d);else{s=[];break}}}s.length===0&&(s=Object.values(t)),await Promise.all(s),e("event",r,i||{})}catch(s){u.error(s)}}function Qr(e,t,n,r){async function i(s,...o){try{if(s==="event"){let[a,c]=o;await Xr(e,t,n,a,c)}else if(s==="config"){let[a,c]=o;await Yr(e,t,n,r,a,c)}else if(s==="consent"){let[a,c]=o;e("consent",a,c)}else if(s==="get"){let[a,c,l]=o;e("get",a,c,l)}else if(s==="set"){let[a]=o;e("set",a)}else e(s,...o)}catch(a){u.error(a)}}return i}function Zr(e,t,n,r,i){let s=function(...o){window[r].push(arguments)};return window[i]&&typeof window[i]=="function"&&(s=window[i]),window[i]=Qr(s,e,t,n),{gtagCore:s,wrappedGtag:window[i]}}function ei(e){let t=window.document.getElementsByTagName("script");for(let n of Object.values(t))if(n.src&&n.src.includes(Ot)&&n.src.includes(e))return n;return null}var ti={"already-exists":"A Firebase Analytics instance with the appId {$id}  already exists. Only one Firebase Analytics instance can be created for each appId.","already-initialized":"initializeAnalytics() cannot be called again with different options than those it was initially called with. It can be called again with the same options to return the existing instance, or getAnalytics() can be used to get a reference to the already-initialized instance.","already-initialized-settings":"Firebase Analytics has already been initialized.settings() must be called before initializing any Analytics instanceor it will have no effect.","interop-component-reg-failed":"Firebase Analytics Interop Component failed to instantiate: {$reason}","invalid-analytics-context":"Firebase Analytics is not supported in this environment. Wrap initialization of analytics in analytics.isSupported() to prevent initialization in unsupported environments. Details: {$errorInfo}","indexeddb-unavailable":"IndexedDB unavailable or restricted in this environment. Wrap initialization of analytics in analytics.isSupported() to prevent initialization in unsupported environments. Details: {$errorInfo}","fetch-throttle":"The config fetch request timed out while in an exponential backoff state. Unix timestamp in milliseconds when fetch request throttling ends: {$throttleEndTimeMillis}.","config-fetch-failed":"Dynamic config fetch failed: [{$httpStatus}] {$responseMessage}","no-api-key":'The "apiKey" field is empty in the local Firebase config. Firebase Analytics requires this field tocontain a valid API key.',"no-app-id":'The "appId" field is empty in the local Firebase config. Firebase Analytics requires this field tocontain a valid app ID.',"no-client-id":'The "client_id" field is empty.'},g=new E("analytics","Analytics",ti);var ni=30,ri=1e3,Se=class{constructor(t={},n=ri){this.throttleMetadata=t,this.intervalMillis=n}getThrottleMetadata(t){return this.throttleMetadata[t]}setThrottleMetadata(t,n){this.throttleMetadata[t]=n}deleteThrottleMetadata(t){delete this.throttleMetadata[t]}},Rt=new Se;function ii(e){return new Headers({Accept:"application/json","x-goog-api-key":e})}async function si(e){let{appId:t,apiKey:n}=e,r={method:"GET",headers:ii(n)},i=Gr.replace("{app-id}",t),s=await fetch(i,r);if(s.status!==200&&s.status!==304){let o="";try{let a=await s.json();a.error?.message&&(o=a.error.message)}catch{}throw g.create("config-fetch-failed",{httpStatus:s.status,responseMessage:o})}return s.json()}async function oi(e,t=Rt,n){let{appId:r,apiKey:i,measurementId:s}=e.options;if(!r)throw g.create("no-app-id");if(!i){if(s)return{measurementId:s,appId:r};throw g.create("no-api-key")}let o=t.getThrottleMetadata(r)||{backoffCount:0,throttleEndTimeMillis:Date.now()},a=new ve;return setTimeout(async()=>{a.abort()},qr),xt({appId:r,apiKey:i,measurementId:s},o,a,t)}async function xt(e,{throttleEndTimeMillis:t,backoffCount:n},r,i=Rt){let{appId:s,measurementId:o}=e;try{await ai(r,t)}catch(a){if(o)return u.warn(`Timed out fetching this Firebase app's measurement ID from the server. Falling back to the measurement ID ${o} provided in the "measurementId" field in the local Firebase config. [${a?.message}]`),{appId:s,measurementId:o};throw a}try{let a=await si(e);return i.deleteThrottleMetadata(s),a}catch(a){let c=a;if(!ci(c)){if(i.deleteThrottleMetadata(s),o)return u.warn(`Failed to fetch this Firebase app's measurement ID from the server. Falling back to the measurement ID ${o} provided in the "measurementId" field in the local Firebase config. [${c?.message}]`),{appId:s,measurementId:o};throw a}let l=Number(c?.customData?.httpStatus)===503?Q(n,i.intervalMillis,ni):Q(n,i.intervalMillis),d={throttleEndTimeMillis:Date.now()+l,backoffCount:n+1};return i.setThrottleMetadata(s,d),u.debug(`Calling attemptFetch again in ${l} millis`),xt(e,d,r,i)}}function ai(e,t){return new Promise((n,r)=>{let i=Math.max(t-Date.now(),0),s=setTimeout(n,i);e.addEventListener(()=>{clearTimeout(s),r(g.create("fetch-throttle",{throttleEndTimeMillis:t}))})})}function ci(e){if(!(e instanceof b)||!e.customData)return!1;let t=Number(e.customData.httpStatus);return t===429||t===500||t===503||t===504}var ve=class{constructor(){this.listeners=[]}addEventListener(t){this.listeners.push(t)}abort(){this.listeners.forEach(t=>t())}};var Ce;async function li(e,t,n,r,i){if(i&&i.global){e("event",n,r);return}else{let s=await t,o={...r,send_to:s};e("event",n,o)}}async function fi(e,t,n,r){if(r&&r.global){let i={};for(let s of Object.keys(n))i[`user_properties.${s}`]=n[s];return e("set",i),Promise.resolve()}else{let i=await t;e("config",i,{update:!0,user_properties:n})}}async function ui(e,t){let n=await e;window[`ga-disable-${n}`]=!t}var De;function di(e){De=e}function hi(e){Ce=e}async function pi(){if(L())try{await $()}catch(e){return u.warn(g.create("indexeddb-unavailable",{errorInfo:e?.toString()}).message),!1}else return u.warn(g.create("indexeddb-unavailable",{errorInfo:"IndexedDB is not available in this environment."}).message),!1;return!0}async function mi(e,t,n,r,i,s,o){let a=oi(e);a.then(h=>{n[h.measurementId]=h.appId,e.options.measurementId&&h.measurementId!==e.options.measurementId&&u.warn(`The measurement ID in the local Firebase config (${e.options.measurementId}) does not match the measurement ID fetched from the server (${h.measurementId}). To ensure analytics events are always sent to the correct Analytics property, update the measurement ID field in the local config or remove it from the local config.`)}).catch(h=>u.error(h)),t.push(a);let c=pi().then(h=>{if(h)return r.getId()}),[l,d]=await Promise.all([a,c]);ei(s)||Kr(s,l.measurementId),De&&(i("consent","default",De),di(void 0)),i("js",new Date);let m=o?.config??{};return m[Wr]="firebase",m.update=!0,d!=null&&(m[Ur]=d),i("config",l.measurementId,m),Ce&&(i("set",Ce),hi(void 0)),l.measurementId}var Te=class{constructor(t){this.app=t}_delete(){return delete T[this.app.options.appId],Promise.resolve()}},T={},At=[],St={},Ae="dataLayer",gi="gtag",vt,Oe,Ct=!1;function bi(){let e=[];if(Le()&&e.push("This is a browser extension environment."),$e()||e.push("Cookies are not available."),e.length>0){let t=e.map((r,i)=>`(${i+1}) ${r}`).join(" "),n=g.create("invalid-analytics-context",{errorInfo:t});u.warn(n.message)}}function yi(e,t,n){bi();let r=e.options.appId;if(!r)throw g.create("no-app-id");if(!e.options.apiKey)if(e.options.measurementId)u.warn(`The "apiKey" field is empty in the local Firebase config. This is needed to fetch the latest measurement ID for this Firebase app. Falling back to the measurement ID ${e.options.measurementId} provided in the "measurementId" field in the local Firebase config.`);else throw g.create("no-api-key");if(T[r]!=null)throw g.create("already-exists",{id:r});if(!Ct){Jr(Ae);let{wrappedGtag:s,gtagCore:o}=Zr(T,At,St,Ae,gi);Oe=s,vt=o,Ct=!0}return T[r]=mi(e,At,St,t,vt,Ae,n),new Te(e)}function Pt(e=me()){e=P(e);let t=R(e,G);return t.isInitialized()?t.getImmediate():wi(e)}function wi(e,t={}){let n=R(e,G);if(n.isInitialized()){let i=n.getImmediate();if(O(t,n.getOptions()))return i;throw g.create("already-initialized")}return n.initialize({options:t})}function Ii(e,t,n){e=P(e),fi(Oe,T[e.app.options.appId],t,n).catch(r=>u.error(r))}function Nt(e,t){e=P(e),ui(T[e.app.options.appId],t).catch(n=>u.error(n))}function ke(e,t,n,r){e=P(e),li(Oe,T[e.app.options.appId],t,n,r).catch(i=>u.error(i))}var Dt="@firebase/analytics",Tt="0.10.27";function Ei(){A(new p(G,(t,{options:n})=>{let r=t.getProvider("app").getImmediate(),i=t.getProvider("installations-internal").getImmediate();return yi(r,i,n)},"PUBLIC")),A(new p("analytics-internal",e,"PRIVATE")),y(Dt,Tt),y(Dt,Tt,"esm2020");function e(t){try{let n=t.getProvider(G).getImmediate();return{logEvent:(r,i,s)=>ke(n,r,i,s),setUserProperties:(r,i)=>Ii(n,r,i)}}catch(n){throw g.create("interop-component-reg-failed",{reason:n})}}}Ei();var _i=pe({apiKey:"AIzaSyACEVtSNKq95j35EQscINK7YGP1oQaVpuI",authDomain:"word-trainer-f1cde.firebaseapp.com",projectId:"word-trainer-f1cde",storageBucket:"word-trainer-f1cde.firebasestorage.app",messagingSenderId:"380782741273",appId:"1:380782741273:web:acd98761ff91bca717e788"},"stats"),x=null;try{x=Pt(_i)}catch{x=null}window.WTAN={ev:(e,t)=>{try{x&&ke(x,e,t||{})}catch{}},off:()=>{try{x&&Nt(x,!1)}catch{}}};})();
/*! Bundled license information:

@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
@firebase/logger/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2017 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/util/dist/index.esm.js:
@firebase/util/dist/index.esm.js:
  (**
   * @license
   * Copyright 2022 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/util/dist/index.esm.js:
  (**
   * @license
   * Copyright 2017 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2021 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/util/dist/index.esm.js:
@firebase/installations/dist/esm/index.esm.js:
@firebase/analytics/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2019 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2020 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/util/dist/index.esm.js:
  (**
   * @license
   * Copyright 2021 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2025 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/util/dist/index.esm.js:
  (**
   * @license
   * Copyright 2025 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/component/dist/esm/index.esm.js:
@firebase/app/dist/esm/index.esm.js:
@firebase/app/dist/esm/index.esm.js:
@firebase/app/dist/esm/index.esm.js:
@firebase/installations/dist/esm/index.esm.js:
@firebase/installations/dist/esm/index.esm.js:
@firebase/installations/dist/esm/index.esm.js:
@firebase/installations/dist/esm/index.esm.js:
@firebase/analytics/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2019 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/app/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2019 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2023 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/app/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2021 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2019 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2026 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

firebase/app/dist/esm/index.esm.js:
@firebase/installations/dist/esm/index.esm.js:
@firebase/analytics/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2020 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)

@firebase/analytics/dist/esm/index.esm.js:
  (**
   * @license
   * Copyright 2020 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
  (**
   * @license
   * Copyright 2019 Google LLC
   *
   * Licensed under the Apache License, Version 2.0 (the "License");
   * you may not use this file except in compliance with the License.
   * You may obtain a copy of the License at
   *
   *   http://www.apache.org/licenses/LICENSE-2.0
   *
   * Unless required by applicable law or agreed to in writing, software
   * distributed under the License is distributed on an "AS IS" BASIS,
   * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
   * See the License for the specific language governing permissions and
   * limitations under the License.
   *)
*/
