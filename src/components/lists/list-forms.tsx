"use client";

import { useAddItem, useItemForm, useItemPhoto, useListForm } from "@/components/lists/use-lists";
import { PhotoPicker } from "@/components/media-files/photo-picker";
import { ActButton } from "@/components/ui/act-button";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FormError, INPUT_CLASS } from "@/components/ui/form";

const LABEL = "block text-sm text-text-secondary";

export function ListForm({ initial }: { initial?: { id: string; name: string } }) {
  const { name, setName, error, pending, submit } = useListForm(initial);
  return (
    <form onSubmit={submit} className="mt-4 space-y-2">
      <label className={LABEL} htmlFor="list-name">{initial ? "Name" : "New list"}</label>
      <div className="flex items-end gap-2">
        <input id="list-name" required maxLength={80} value={name} onChange={(e) => setName(e.target.value)} placeholder="Favourite watches" className={`${INPUT_CLASS} min-w-0`} />
        <Button type="submit" variant="primary" className="shrink-0" disabled={pending || !name.trim()}>{pending ? "Saving…" : initial ? "Save" : "Create list"}</Button>
      </div>
      <FormError error={error} />
    </form>
  );
}

export function AddItem({ listId }: { listId: string }) {
  const { text, setText, note, setNote, photo, saving, visiting, submit } = useAddItem(listId);
  return (
    <Card className="mt-3">
      <form onSubmit={submit} className="space-y-3">
        <label className="sr-only" htmlFor="new-item">Paste a link or type a name</label>
        <div className="flex items-end gap-2">
          <input id="new-item" required maxLength={2200} readOnly={saving} value={text} onChange={(e) => setText(e.target.value)} placeholder="Paste a link or type a name" autoComplete="off" autoCapitalize="sentences" className={`${INPUT_CLASS} min-w-0`} />
          <Button type="submit" variant="primary" className="shrink-0" disabled={saving || !text.trim()}>{saving ? "Saving…" : "Add"}</Button>
        </div>
        <p role="status" className="text-xs text-text-muted">{visiting ? "Getting its title and picture…" : "For a link, Atlas visits the page once to get its title and picture."}</p>
        <details>
          <summary className="flex min-h-11 cursor-pointer items-center text-sm text-text-secondary">Add a note or photo</summary>
          <div className="space-y-3 pt-1">
            <label className={LABEL}>Note (optional)<textarea rows={2} maxLength={1000} readOnly={saving} value={note} onChange={(e) => setNote(e.target.value)} className={`${INPUT_CLASS} h-auto py-2`} /></label>
            {photo.shot ? (
              <div className="flex items-center gap-3">
                {/* eslint-disable-next-line @next/next/no-img-element -- not uploaded yet */}
                <img src={photo.shot.url} alt="The photo you chose" className="size-20 rounded-lg object-cover" />
                <Button type="button" variant="ghost" size="sm" disabled={saving} onClick={photo.clear}>Take it off</Button>
              </div>
            ) : <PhotoPicker busy={saving} onPhoto={photo.onPhoto} />}
          </div>
        </details>
        <FormError error={photo.msg} />
      </form>
    </Card>
  );
}

type Item = { id: string; title: string; url: string | null; note: string | null; fileId: string | null };

export function ItemForm({ listId, item }: { listId: string; item: Item }) {
  const { values, set, error, pending, submit } = useItemForm(listId, item);
  const photoUrl = `/api/lists/${listId}/items/${item.id}/photo`, photo = useItemPhoto(photoUrl);
  return (
    <div className="mt-4 space-y-4">
      <Card>
        <form onSubmit={submit} className="space-y-4">
          <label className={LABEL}>Name<input required maxLength={200} value={values.title} onChange={(e) => set("title", e.target.value)} className={INPUT_CLASS} /></label>
          <label className={LABEL}>Link (optional)<input type="url" inputMode="url" pattern="[hH][tT][tT][pP][sS]?://.+" title="A link that starts with http:// or https://" maxLength={2000} value={values.url} onChange={(e) => set("url", e.target.value)} className={INPUT_CLASS} /></label>
          <label className={LABEL}>Note (optional)<textarea rows={3} maxLength={1000} value={values.note} onChange={(e) => set("note", e.target.value)} className={`${INPUT_CLASS} h-auto py-2`} /></label>
          <FormError error={error} />
          <Button type="submit" variant="primary" size="lg" className="w-full" disabled={pending || !values.title.trim()}>{pending ? "Saving…" : "Save changes"}</Button>
        </form>
      </Card>
      <Card className="space-y-3">
        <h2 className="text-sm font-semibold text-text-secondary">Picture</h2>
        {item.fileId ? (
          <div className="flex items-end gap-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- private, authenticated */}
            <img src={`/api/files/${item.fileId}`} alt={`Picture of ${item.title}`} className="aspect-square w-32 rounded-lg object-cover" />
            <ActButton url={photoUrl} method="DELETE" ask={`Remove the picture from “${item.title}”?`}>Remove</ActButton>
          </div>
        ) : null}
        <PhotoPicker busy={photo.busy} onPhoto={photo.onPhoto} />
        <FormError error={photo.msg} />
      </Card>
    </div>
  );
}
