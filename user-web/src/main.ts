import { createApp } from 'vue';
import { createPinia } from 'pinia';
import { Dialog, Loading } from 'vant';
import 'vant/lib/index.css';
import App from './App.vue';
import router from './router';
import { startVersionUpdateChecker } from './utils/versionUpdate';
import './styles/index.css';
import './styles/typography.css';
import './styles/study.css';

const app = createApp(App);

app
  .use(createPinia())
  .use(router)
  .use(Dialog)
  .use(Loading)
  .mount('#app');

startVersionUpdateChecker(router);
