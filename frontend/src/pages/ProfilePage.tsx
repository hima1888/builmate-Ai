import { UserRound } from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  Button,
  Card,
  CenteredSpinner,
  ErrorNote,
  Field,
  Input,
  Page,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui";
import { toast } from "@/lib/toast";
import { useMe, useUpdateProfile } from "@/services/workspace";
import type { Profile, SkillLevel } from "@/types/workspace";

export function ProfilePage() {
  const { data: me, isLoading, error } = useMe();
  return (
    <Page>
      <PageHeader
        icon={<UserRound className="size-5" />}
        title="Your profile"
        description="BuildMate uses this to tailor explanations, ideas and roadmaps to you."
      />
      <div className="mt-8">
        {isLoading ? (
          <CenteredSpinner />
        ) : error || !me ? (
          <ErrorNote>Couldn't load your profile: {error?.message}</ErrorNote>
        ) : (
          <ProfileForm key={me.id} profile={me.profile} />
        )}
      </div>
    </Page>
  );
}

function ProfileForm({ profile }: { profile: Profile }) {
  const update = useUpdateProfile();
  const [form, setForm] = useState(profile);
  const set = <K extends keyof Profile>(k: K, v: Profile[K]) => setForm((f) => ({ ...f, [k]: v }));
  const dirty = (Object.keys(form) as (keyof Profile)[]).some((k) => form[k] !== profile[k]);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const { display_name, institution, course, skill_level, interests, skills } = form;
    update.mutate(
      { display_name: display_name.trim(), institution, course, skill_level, interests, skills },
      { onSuccess: () => toast("Profile saved.", "success") },
    );
  };

  return (
    <Card className="p-6">
      <form onSubmit={submit} className="space-y-5">
        <div className="flex items-center gap-4">
          <div className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-spark-400 to-ember-500 text-xl font-semibold text-[#16120c]">
            {(form.display_name || profile.email || "?").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <p className="truncate font-medium text-ink-50">{form.display_name || "Student"}</p>
            <p className="truncate text-sm text-ink-400">{profile.email}</p>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Display name">
            <Input
              required
              maxLength={100}
              value={form.display_name}
              onChange={(e) => set("display_name", e.target.value)}
            />
          </Field>
          <Field label="Skill level">
            <Select
              value={form.skill_level}
              onChange={(e) => set("skill_level", e.target.value as SkillLevel)}
            >
              <option value="beginner">Beginner</option>
              <option value="intermediate">Intermediate</option>
              <option value="advanced">Advanced</option>
            </Select>
          </Field>
          <Field label="College / school" hint="optional">
            <Input
              maxLength={200}
              value={form.institution}
              onChange={(e) => set("institution", e.target.value)}
              placeholder="e.g. JNTU Hyderabad"
            />
          </Field>
          <Field label="Course / year" hint="optional">
            <Input
              maxLength={200}
              value={form.course}
              onChange={(e) => set("course", e.target.value)}
              placeholder="e.g. B.Tech CSE, 3rd year"
            />
          </Field>
        </div>
        <Field label="Skills you already have" hint="optional">
          <Textarea
            rows={2}
            maxLength={1000}
            value={form.skills}
            onChange={(e) => set("skills", e.target.value)}
            placeholder="e.g. Python basics, HTML/CSS, some SQL"
          />
        </Field>
        <Field label="Interests and goals" hint="optional">
          <Textarea
            rows={2}
            maxLength={1000}
            value={form.interests}
            onChange={(e) => set("interests", e.target.value)}
            placeholder="e.g. web development, machine learning, getting an internship"
          />
        </Field>
        {update.error && <ErrorNote>{update.error.message}</ErrorNote>}
        <div className="flex justify-end gap-2">
          <Button type="button" variant="ghost" disabled={!dirty} onClick={() => setForm(profile)}>
            Reset
          </Button>
          <Button type="submit" variant="primary" disabled={!dirty} loading={update.isPending}>
            Save profile
          </Button>
        </div>
      </form>
    </Card>
  );
}
