// YouTube Upload — student connects their own channel with Google OAuth
// (youtube.upload scope) and uploads a video made elsewhere, from this site.
// Needs the site owner's Google OAuth Client ID (Setup page). Without it,
// drafts/metadata are saved and YouTube Studio opens for manual upload.
import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ExternalLink, Trash2, Upload, Youtube } from "lucide-react";
import { api } from "./api";
import { FIELDS } from "./fields";

import {
  btnCls,
  btnPrimary,
  btnSmall,
  cardCls,
  copyText,
  errMsg,
  Field,
  inputCls,
  Notice,
  SectionTitle,
  useT,
} from "./ui";

declare global {
  interface Window {
    google?: {
      accounts: {
        oauth2: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (resp: { access_token?: string; error?: string }) => void;
          }) => { requestAccessToken: () => void };
        };
      };
    };
  }
}

function loadGis(): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.google?.accounts?.oauth2) return resolve();
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error("Google sign-in script could not load."));
    document.head.appendChild(script);
  });
}

async function getAccessToken(clientId: string): Promise<string> {
  await loadGis();
  const google = window.google;
  if (!google) throw new Error("Google sign-in is not available.");
  return new Promise((resolve, reject) => {
    const client = google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      scope: "https://www.googleapis.com/auth/youtube.upload",
      callback: (resp) => {
        if (resp.access_token) resolve(resp.access_token);
        else reject(new Error(resp.error ?? "Google sign-in was cancelled."));
      },
    });
    client.requestAccessToken();
  });
}

/** Resumable upload to the student's own channel with progress. */
async function resumableUpload(
  accessToken: string,
  file: File,
  meta: { title: string; description: string; tags: string[]; privacy: string },
  onProgress: (pct: number) => void,
): Promise<string> {
  const start = await fetch(
    "https://www.googleapis.com/upload/youtube/v3/videos?uploadType=resumable&part=snippet,status",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
        "X-Upload-Content-Length": String(file.size),
        "X-Upload-Content-Type": file.type || "video/*",
      },
      body: JSON.stringify({
        snippet: {
          title: meta.title,
          description: meta.description,
          tags: meta.tags,
          categoryId: "27",
        },
        status: { privacyStatus: meta.privacy, selfDeclaredMadeForKids: false },
      }),
    },
  );
  if (!start.ok) throw new Error(`YouTube upload session failed (${start.status}).`);
  const sessionUrl = start.headers.get("Location");
  if (!sessionUrl) throw new Error("YouTube did not return an upload session URL.");

  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", sessionUrl);
    xhr.setRequestHeader("Content-Type", file.type || "video/*");
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText) as { id?: string };
          resolve(data.id ?? "");
        } catch {
          resolve("");
        }
      } else {
        reject(new Error(`Upload failed (${xhr.status}): ${xhr.responseText.slice(0, 200)}`));
      }
    };
    xhr.onerror = () => reject(new Error("Upload failed — network error. Try again."));
    xhr.send(file);
  });
}

export function YouTubeModule({ token }: { token: string }) {
  const t = useT();
  const queryClient = useQueryClient();
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [channelName, setChannelName] = useState<string | null>(null);
  const [channelUrl, setChannelUrl] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [tags, setTags] = useState("");
  const [privacy, setPrivacy] = useState<"private" | "unlisted" | "public">("private");
  const [progress, setProgress] = useState<number | null>(null);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const yt = useQuery({ queryKey: ["youtube", token], queryFn: () => api.getYouTube({ token }) });
  const invalidate = () => {
    void queryClient.invalidateQueries({ queryKey: ["youtube", token] });
    void queryClient.invalidateQueries({ queryKey: ["me", token] });
  };
  const saveChannel = useMutation({
    mutationFn: () =>
      api.saveYouTubeChannel({
        token,
        channelName: channelName ?? yt.data?.channelName ?? "",
        channelUrl: channelUrl ?? yt.data?.channelUrl ?? "",
      }),
    onSuccess: () => {
      invalidate();
      setNotice(t("Channel সেভ হয়েছে ✓", "Channel saved ✓"));
    },
    onError: (e) => setError(errMsg(e)),
  });
  const saveDraft = useMutation({
    mutationFn: (args: {
      id?: number;
      status: "draft" | "uploading" | "uploaded" | "failed";
      videoId?: string;
    }) =>
      api.saveYouTubeUpload({
        token,
        id: args.id,
        title,
        description,
        tags,
        privacy,
        fileName: file?.name ?? "",
        status: args.status,
        videoId: args.videoId ?? "",
      }),
    onSuccess: invalidate,
    onError: (e) => setError(errMsg(e)),
  });
  const deleteUpload = useMutation({
    mutationFn: (id: number) => api.deleteYouTubeUpload({ token, id }),
    onSuccess: invalidate,
    onError: (e) => setError(errMsg(e)),
  });

  const clientId = yt.data?.oauthClientId ?? "";

  async function uploadNow() {
    setError("");
    if (!file) {
      setError(t("আগে video ফাইল বেছে নাও।", "Choose a video file first."));
      return;
    }
    if (!title.trim()) {
      setError(t("Video title দাও।", "Enter a video title."));
      return;
    }
    if (!clientId) {
      setError(
        t(
          "সরাসরি upload চালু করতে owner-কে Setup page-এ Google OAuth Client ID বসাতে হবে। ততক্ষণ draft সেভ করে YouTube Studio থেকে upload করো।",
          "Direct upload needs the owner to add a Google OAuth Client ID in Setup. Until then, save a draft and upload via YouTube Studio.",
        ),
      );
      return;
    }
    setUploading(true);
    setProgress(0);
    let draftId: number | undefined;
    try {
      const draft = await saveDraft.mutateAsync({ status: "uploading" });
      draftId = draft.id;
      setNotice(t("Google-এ login করে channel অনুমতি দাও…", "Sign in with Google and allow channel access…"));
      const accessToken = await getAccessToken(clientId);
      setNotice(t("Video upload হচ্ছে…", "Uploading video…"));
      const videoId = await resumableUpload(
        accessToken,
        file,
        {
          title: title.trim(),
          description,
          tags: tags.split(",").map((x) => x.trim()).filter(Boolean),
          privacy,
        },
        setProgress,
      );
      await saveDraft.mutateAsync({ id: draftId, status: "uploaded", videoId });
      setNotice(
        t(
          `Upload হয়ে গেছে ✓${videoId ? ` Video ID: ${videoId}` : ""}`,
          `Uploaded ✓${videoId ? ` Video ID: ${videoId}` : ""}`,
        ),
      );
    } catch (e) {
      setError(errMsg(e));
      if (draftId) {
        try {
          await saveDraft.mutateAsync({ id: draftId, status: "failed" });
        } catch {
          /* keep original error */
        }
      }
    } finally {
      setUploading(false);
      setProgress(null);
      invalidate();
    }
  }

  return (
    <div>
      <SectionTitle
        sub={t(
          "Video অন্য জায়গায় তৈরি করো, এখান থেকে নিজের YouTube channel-এ upload করো।",
          "Make the video elsewhere, upload it to your own YouTube channel from here.",
        )}
      >
        YouTube Upload
      </SectionTitle>
      {error ? (
        <div className="mb-3">
          <Notice kind="error">{error}</Notice>
        </div>
      ) : null}
      {notice ? (
        <div className="mb-3">
          <Notice kind="ok">{notice}</Notice>
        </div>
      ) : null}

      {yt.isPending ? (
        <p className="text-[var(--dim)]">{t("লোড হচ্ছে…", "Loading…")}</p>
      ) : yt.error ? (
        <Notice kind="error">{errMsg(yt.error)}</Notice>
      ) : (
        <>
          {!clientId ? (
            <div className="mb-4">
              <Notice kind="info">
                {t(
                  "Setup দরকার: সরাসরি এখান থেকে upload চালু করতে website-এর owner-কে Google Cloud-এ YouTube Data API v3 চালু করে OAuth Client ID বানিয়ে Setup page-এ বসাতে হবে। ততক্ষণ নিচে draft/metadata সেভ করে “YouTube Studio খোলো” দিয়ে upload করতে পারবে। কারো Google password এখানে চাওয়া হয় না — login হবে Google-এর নিজের পেজে।",
                  "Setup needed: for direct upload from here, the site owner must enable YouTube Data API v3 in Google Cloud, create an OAuth Client ID, and paste it in Setup. Until then, save drafts/metadata below and upload via “Open YouTube Studio”. No Google password is ever asked here — sign-in happens on Google's own page.",
                )}
              </Notice>
            </div>
          ) : (
            <div className="mb-4">
              <Notice kind="ok">
                {t(
                  "Google OAuth setup করা আছে — “Upload to YouTube” চাপলে Google login খুলবে, নিজের channel বেছে অনুমতি দিলেই video upload হবে।",
                  "Google OAuth is configured — tap “Upload to YouTube”, sign in with Google, allow your channel, and the video uploads.",
                )}
              </Notice>
            </div>
          )}

          <section className={cardCls}>
            <h3 className="flex items-center gap-2 font-bold">
              <Youtube size={20} className="text-[var(--accent)]" aria-hidden />
              {t("আমার YouTube Channel", "My YouTube Channel")}
            </h3>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <Field label={t("Channel name", "Channel name")}>
                <input
                  {...FIELDS.saveYouTubeChannel.channelName} aria-label="Channel name"
                  className={inputCls}
                  value={channelName ?? yt.data.channelName}
                  onChange={(e) => setChannelName(e.target.value)}
                  placeholder="IT Computer City"
                />
              </Field>
              <Field label={t("Channel URL", "Channel URL")}>
                <input
                  {...FIELDS.saveYouTubeChannel.channelUrl} aria-label="Channel URL"
                  className={inputCls}
                  value={channelUrl ?? yt.data.channelUrl}
                  onChange={(e) => setChannelUrl(e.target.value)}
                  placeholder="https://www.youtube.com/@yourchannel"
                />
              </Field>
            </div>
            <button type="button" className={`${btnCls} mt-3`} onClick={() => saveChannel.mutate()}>
              {t("Channel সেভ করো", "Save channel")}
            </button>
          </section>

          <section className={`${cardCls} mt-4`}>
            <h3 className="font-bold">{t("নতুন Video Upload", "Upload a new video")}</h3>
            <div className="mt-3 grid gap-3">
              <div>
                <span className="mb-1 block text-sm font-medium text-[var(--dim)]">
                  {t("Video ফাইল (অন্য জায়গায় তৈরি)", "Video file (made elsewhere)")}
                </span>
                <button type="button" className={btnCls} onClick={() => fileRef.current?.click()}>
                  <Upload size={16} aria-hidden />
                  {file
                    ? `${file.name} (${(file.size / 1024 / 1024).toFixed(1)} MB)`
                    : t("Video বেছে নাও (MP4, MOV, WEBM…)", "Choose video (MP4, MOV, WEBM…)")}
                </button>
                <input
                  ref={fileRef}
                  type="file"
                  accept="video/*"
                  className="hidden"
                  aria-label={t("Video ফাইল", "Video file")}
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                />
              </div>
              <Field label={t("Title * (সর্বোচ্চ 100 অক্ষর)", "Title * (max 100 chars)")}>
                <input
                  {...FIELDS.saveYouTubeUpload.title} aria-label="Video title"
                  className={inputCls}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                />
              </Field>
              <Field label={t("Description", "Description")}>
                <textarea
                  {...FIELDS.saveYouTubeUpload.description} aria-label="Video description"
                  className={`${inputCls} min-h-24`}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                />
              </Field>
              <div className="grid gap-3 sm:grid-cols-2">
                <Field label={t("Tags (comma দিয়ে)", "Tags (comma separated)")}>
                  <input
                    {...FIELDS.saveYouTubeUpload.tags} aria-label="Video tags"
                    className={inputCls}
                    value={tags}
                    onChange={(e) => setTags(e.target.value)}
                    placeholder="it computer city, tutorial, design"
                  />
                </Field>
                <Field label={t("Privacy", "Privacy")}>
                  <select
                    aria-label="Video privacy"
                    className={inputCls}
                    value={privacy}
                    onChange={(e) => setPrivacy(e.target.value as typeof privacy)}
                  >
                    <option value="private">{t("Private", "Private")}</option>
                    <option value="unlisted">{t("Unlisted", "Unlisted")}</option>
                    <option value="public">{t("Public", "Public")}</option>
                  </select>
                </Field>
              </div>
            </div>
            {progress != null ? (
              <div className="mt-4">
                <div className="h-3 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className="h-full bg-[var(--accent)] transition-all"
                    style={{ width: `${progress}%` }}
                  />
                </div>
                <p className="mt-1 text-sm text-[var(--dim)]">
                  {t(`Upload হচ্ছে… ${progress}%`, `Uploading… ${progress}%`)}
                </p>
              </div>
            ) : null}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                className={btnPrimary}
                disabled={uploading}
                onClick={() => void uploadNow()}
              >
                <Youtube size={16} aria-hidden />
                {uploading ? t("Upload হচ্ছে…", "Uploading…") : t("Upload to YouTube", "Upload to YouTube")}
              </button>
              <button
                type="button"
                className={btnCls}
                disabled={!title.trim() || saveDraft.isPending}
                onClick={async () => {
                  await saveDraft.mutateAsync({ status: "draft" });
                  setNotice(t("Draft সেভ হয়েছে ✓", "Draft saved ✓"));
                }}
              >
                {t("Draft সেভ করো", "Save draft")}
              </button>
              <button
                type="button"
                className={btnCls}
                onClick={async () => {
                  await copyText(
                    `Title: ${title}\n\nDescription:\n${description}\n\nTags: ${tags}\nPrivacy: ${privacy}`,
                  );
                  setNotice(t("Metadata কপি হয়েছে ✓", "Metadata copied ✓"));
                }}
              >
                {t("Metadata কপি", "Copy metadata")}
              </button>
              <a
                href="https://studio.youtube.com"
                target="_blank"
                rel="noreferrer"
                className={btnCls}
              >
                {t("YouTube Studio খোলো", "Open YouTube Studio")} <ExternalLink size={14} aria-hidden />
              </a>
            </div>
          </section>

          <h3 className="mt-6 mb-3 text-lg font-bold">{t("আমার Upload History", "My upload history")}</h3>
          {yt.data.uploads.length ? (
            <div className="grid gap-3">
              {yt.data.uploads.map((u) => (
                <div key={u.id} className={cardCls}>
                  <div className="flex flex-wrap items-start gap-2">
                    <div className="min-w-0 flex-1">
                      <p className="font-bold">{u.title}</p>
                      <p className="text-xs text-[var(--dim)]">
                        {u.fileName} · {u.privacy} · {new Date(u.createdAt).toLocaleString()}
                      </p>
                      {u.videoId ? (
                        <a
                          href={`https://www.youtube.com/watch?v=${u.videoId}`}
                          target="_blank"
                          rel="noreferrer"
                          className="mt-1 inline-flex items-center gap-1 text-sm font-semibold text-[var(--accent2)]"
                        >
                          youtube.com/watch?v={u.videoId} <ExternalLink size={14} aria-hidden />
                        </a>
                      ) : null}
                    </div>
                    <span
                      className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                        u.status === "uploaded"
                          ? "bg-green-950 text-green-300"
                          : u.status === "failed"
                            ? "bg-red-950 text-red-300"
                            : "bg-zinc-800 text-zinc-300"
                      }`}
                    >
                      {u.status}
                    </span>
                    <button
                      type="button"
                      className={btnSmall}
                      aria-label={`${t("মুছো", "Delete")} ${u.title}`}
                      onClick={() => deleteUpload.mutate(u.id)}
                    >
                      <Trash2 size={14} aria-hidden />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <p className="text-[var(--dim)]">{t("এখনো কোনো upload নেই।", "No uploads yet.")}</p>
          )}
        </>
      )}
    </div>
  );
}
