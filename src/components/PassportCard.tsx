import { useEffect, useState } from "react";
import type { CSSProperties } from "react";
import { Download, ImagePlus, LockKeyhole, Save, ShieldCheck, UserRound } from "lucide-react";
import type { PassportProfile } from "../bridge";

const EMPTY: PassportProfile = {
  version: 1, displayName: "", username: "", bio: "", locale: "", avatarDataUrl: null,
  profileVisibility: false,
  customization: { accentColor: "#79648C", surface: "ivory", header: "lavender", typography: "modern", cornerStyle: "rounded" },
  createdAt: 0, updatedAt: 0,
};

export function PassportCard() {
  const [profile, setProfile] = useState<PassportProfile>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let alive = true;
    window.loom?.passport.get().then((value) => { if (alive) setProfile(value); })
      .catch((error) => { if (alive) setMessage(String(error?.message ?? error)); })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, []);

  const patch = (value: Partial<PassportProfile>) => setProfile((current) => ({ ...current, ...value }));
  const save = async () => {
    setSaving(true); setMessage("");
    try {
      const { displayName, username, bio, locale, avatarDataUrl, profileVisibility, customization } = profile;
      setProfile(await window.loom!.passport.update({ displayName, username, bio, locale, avatarDataUrl, profileVisibility, customization }));
      setMessage("Passport saved on this device.");
    } catch (error) { setMessage(String((error as Error)?.message ?? error)); }
    finally { setSaving(false); }
  };
  const exportProfile = async () => {
    try {
      const json = await window.loom!.passport.export();
      const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
      const anchor = document.createElement("a"); anchor.href = url; anchor.download = "ordinal-passport.json"; anchor.click();
      URL.revokeObjectURL(url); setMessage("Passport export prepared.");
    } catch (error) { setMessage(String((error as Error)?.message ?? error)); }
  };
  const chooseAvatar = async (file?: File) => {
    if (!file) return;
    if (!/^image\\/(png|jpeg|webp)$/.test(file.type) || file.size > 1_000_000) {
      setMessage("Choose a PNG, JPEG, or WebP image under 1 MB."); return;
    }
    const reader = new FileReader();
    reader.onload = () => patch({ avatarDataUrl: String(reader.result) });
    reader.onerror = () => setMessage("Could not read that image.");
    reader.readAsDataURL(file);
  };

  if (loading) return <div className="passport-loading">Preparing your Passport…</div>;

  return (
    <div className="passport-editor">
      <div className="passport-intro">
        <div className="passport-intro-icon"><ShieldCheck size={17} /></div>
        <div><strong>Your identity, on your device.</strong><p>Ordinal Passport is a local profile card. Nothing is published or synced to a server.</p></div>
      </div>
      <div className={`passport-preview surface-${profile.customization.surface}`}>
        <div className={`passport-preview-head header-${profile.customization.header}`} style={{ "--passport-accent": profile.customization.accentColor } as CSSProperties}>
          <span>ORDINAL <b>·</b> PASSPORT</span><span>01</span>
        </div>
        <div className="passport-preview-body">
          <div className="passport-avatar">{profile.avatarDataUrl ? <img src={profile.avatarDataUrl} alt="Passport avatar" /> : <UserRound size={25} />}</div>
          <div className="passport-preview-name">{profile.displayName || "Your name"}</div>
          <div className="passport-preview-handle">{profile.username ? `@${profile.username}` : "@username"}</div>
          <p>{profile.bio || "A short introduction belongs here."}</p>
          <div className="passport-preview-locale">{profile.locale || "LANGUAGE / REGION"}</div>
        </div>
      </div>
      <div className="passport-form-grid">
        <label>Display name<input className="prof-input" maxLength={80} value={profile.displayName} onChange={(e) => patch({ displayName: e.target.value })} placeholder="Your name" /></label>
        <label>Username<input className="prof-input" maxLength={30} value={profile.username} onChange={(e) => patch({ username: e.target.value.replace(/[^a-zA-Z0-9_.-]/g, "") })} placeholder="username" /></label>
        <label className="passport-wide">Bio<textarea className="prof-textarea" rows={2} maxLength={240} value={profile.bio} onChange={(e) => patch({ bio: e.target.value })} placeholder="A little about you" /></label>
        <label>Language / region<input className="prof-input" maxLength={35} value={profile.locale} onChange={(e) => patch({ locale: e.target.value })} placeholder="en-IN" /></label>
        <label className="passport-avatar-upload">Avatar <span><ImagePlus size={13} /> Choose image<input type="file" accept="image/png,image/jpeg,image/webp" onChange={(e) => void chooseAvatar(e.target.files?.[0])} /></span></label>
      </div>
      <label className="passport-visibility"><input type="checkbox" checked={profile.profileVisibility} onChange={(e) => patch({ profileVisibility: e.target.checked })} /><span><strong>Profile visibility preference</strong><small>Saved as a preference only. Ordinal does not currently publish Passport profiles.</small></span></label>
      <div className="passport-actions">
        <button type="button" className="btn btn-primary btn-sm" onClick={() => void save()} disabled={saving}><Save size={12} /> {saving ? "Saving…" : "Save Passport"}</button>
        <button type="button" className="btn btn-sm" onClick={() => void exportProfile()}><Download size={12} /> Export JSON</button>
      </div>
      <div className="passport-status" role="status">{message || <><LockKeyhole size={12} /> Stored in Ordinal's encrypted local profile.</>}</div>
    </div>
  );
}
