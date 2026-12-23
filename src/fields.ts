// Input constraints mirrored from the original server schemas
// (maxLength etc.), spread onto form inputs.
const f = (maxLength: number) => ({ maxLength });
export const FIELDS = {
  register: { name: f(80), email: f(160), username: f(30), password: f(200) },
  login: { identifier: f(160) },
  updateProfile: { name: f(80), bio: f(300) },
  setYouTubeClientId: { clientId: f(200) },
  saveLink: { url: f(2000), title: f(160), description: f(400) },
  saveGroup: { name: f(80), description: f(300) },
  analyzeReference: { direction: f(500) },
  generateImage: { prompt: f(1000) },
  saveStockPackage: { title: f(200), category: f(120), description: f(1000), keywords: f(1000) },
  saveYouTubeChannel: { channelName: f(120), channelUrl: f(500) },
  saveYouTubeUpload: { title: f(100), description: f(5000), tags: f(500) },
};
