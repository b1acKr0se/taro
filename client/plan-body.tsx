/**
 * The whole plan as a page (TR-311), in View plan, the Ticket tab's Plan, the Accept card and an
 * older plan's sheet: a small line naming the ticket, the Goal as the headline, the Summary under it,
 * then What you'll see screen by screen with each screen's mockups under its own text (side by side
 * on a wide page, one under another on a phone), the choices as a two-column table, Out of scope and
 * How I'll prove it side by side, and Size. A plan asked again marks what is new or changed since the
 * plan the user last answered in green, under a caption saying so (TR-151).
 */
import type { PluginTheme } from "@getpaseo/plugin";
import { openExternalUrl } from "@getpaseo/plugin/client";
import { useToast } from "@getpaseo/plugin/client/react-native";
import { useMemo, useState, type ReactNode } from "react";
import { Text, View } from "react-native";

import type { MockupsView } from "../shared/contracts";
import { choiceRow, mockupColumns, PLAN_WIDE_WIDTH } from "../shared/plan-layout";
import { splitChoice, type ParsedPlan, type PlanImage, type PlanSection, type PlanSectionKey } from "../shared/plan";
import type { PlanChanges } from "../shared/plan-changes";
import { errorText } from "./format";
import { ImageThumbnail, type GalleryImage } from "./image-view";
import { Markdown, MarkdownInline } from "./markdown";
import { MockupList } from "./mockup-view";
import { SPACE } from "./spacing";
import { withAlpha } from "./tint";
import { FONT_SIZE, lineHeightFor } from "./type-scale";

/** What the plan marks green, and the caption saying since when; null caption when nothing changed. */
export interface PlanMarks {
  changes: PlanChanges;
  caption: string | null;
}

/** On a wide page a mockup is at most this tall: a phone shot keeps its shape beside the others instead of filling the row. */
const MOCKUP_MAX_HEIGHT = 640;
/** On a phone a mockup takes the full width, whatever its height. */
const MOCKUP_FULL_HEIGHT = 10_000;
/** Below this width the choices table puts each why under its choice. */
const CHOICES_STACK_BELOW = 460;
/** The choices table's first column, a share of its width. */
const CHOICE_COLUMN = "42%";

/** Sections drawn in their own places: the headline and summary at the top, the closing pair and Size at the end. */
const PLACED: ReadonlySet<PlanSectionKey> = new Set(["goal", "summary", "outOfScope", "proof", "size"]);

export function useOpenLink(): (url: string) => void {
  const toast = useToast();
  return (url) => void openExternalUrl(url).catch((caught: unknown) => toast.error(errorText(caught)));
}

/** The line above a plan with changes saying what its green means (TR-151). */
export function ChangesCaption({ caption, theme, lines }: { caption: string | null; theme: PluginTheme; lines?: number | undefined }) {
  if (caption === null) return null;
  return (
    <Text style={{ color: theme.colors.statusSuccess, fontSize: FONT_SIZE.caption, fontWeight: "600" }} numberOfLines={lines}>
      {caption}
    </Text>
  );
}

/** The "your answer" tag beside a choice the user decided. */
export function YourAnswerTag({ theme }: { theme: PluginTheme }) {
  const { colors } = theme;
  return (
    <View style={{ alignSelf: "flex-start", borderWidth: 1, borderColor: withAlpha(colors.statusSuccess, 0.6), borderRadius: 999, paddingHorizontal: SPACE.sm, paddingVertical: 1 }}>
      <Text style={{ color: colors.statusSuccess, fontSize: FONT_SIZE.micro, fontWeight: "700", letterSpacing: 0.8 }}>YOUR ANSWER</Text>
    </View>
  );
}

export function PlanBody({
  plan,
  marks = null,
  theme,
  proof = null,
  mockups = null,
  eyebrow = null,
}: {
  plan: ParsedPlan;
  marks?: PlanMarks | null;
  theme: PluginTheme;
  /** An older ticket's criteria, under How I'll prove it. */
  proof?: ReactNode;
  /** The plan's images against the evidence folder; without it an image shows as its caption. */
  mockups?: MockupsView | null;
  /** The small line above the headline (`planEyebrow`). */
  eyebrow?: string | null;
}) {
  const openLink = useOpenLink();
  const [width, setWidth] = useState<number | null>(null);
  const wide = width !== null && width >= PLAN_WIDE_WIDTH;
  const { colors } = theme;
  const styles = useMemo(
    () => ({
      page: { gap: wide ? SPACE.xxl + SPACE.sm : SPACE.xxl },
      top: { gap: SPACE.sm },
      eyebrow: { color: colors.foregroundMuted, fontSize: FONT_SIZE.micro, fontWeight: "700" as const, letterSpacing: 1 },
      headline: {
        color: colors.foreground,
        fontSize: wide ? FONT_SIZE.display : FONT_SIZE.heading,
        fontWeight: "700" as const,
        lineHeight: Math.round((wide ? FONT_SIZE.display : FONT_SIZE.heading) * 1.3),
      },
      summary: { color: colors.foreground, fontSize: FONT_SIZE.content, lineHeight: lineHeightFor(FONT_SIZE.content) },
      section: { gap: SPACE.md },
      kicker: { color: colors.foregroundMuted, fontSize: FONT_SIZE.micro, fontWeight: "700" as const, letterSpacing: 1 },
      screen: { gap: SPACE.sm },
      screens: { gap: SPACE.xxl },
      screenTitle: { color: colors.foreground, fontSize: wide ? FONT_SIZE.heading : FONT_SIZE.subtitle, fontWeight: "700" as const, lineHeight: lineHeightFor(wide ? FONT_SIZE.heading : FONT_SIZE.subtitle) },
      text: { color: colors.foreground, fontSize: FONT_SIZE.content, lineHeight: lineHeightFor(FONT_SIZE.content) },
      muted: { color: colors.foregroundMuted },
      bullets: { gap: SPACE.xs },
      bullet: { flexDirection: "row" as const, gap: SPACE.sm },
      marker: { color: colors.foregroundMuted, fontSize: FONT_SIZE.content, lineHeight: lineHeightFor(FONT_SIZE.content) },
      bulletText: { flex: 1, minWidth: 0 },
      changed: { color: colors.statusSuccess },
      // Markdown keeps its own text colour: changed prose of more than one line gets a green rule beside it.
      changedBlock: { borderLeftWidth: 2, borderLeftColor: colors.statusSuccess, paddingLeft: SPACE.sm },
      pair: { flexDirection: wide ? ("row" as const) : ("column" as const), gap: SPACE.xxl },
      pairColumn: wide ? { flex: 1, minWidth: 0 } : {},
    }),
    [colors, wide],
  );
  const inline = (text: string, size: number = FONT_SIZE.content) => <MarkdownInline text={text} theme={theme} fontSize={size} onOpenLink={openLink} wholeIds />;
  const changesOf = (section: PlanSection) => marks?.changes.sections[plan.sections.indexOf(section)];
  const byKey = (key: PlanSectionKey) => plan.sections.find((section) => section.key === key);

  // Every image that exists, in page order: the set each one's full-size view moves through.
  const gallery: GalleryImage[] = useMemo(() => {
    const see = plan.sections.find((section) => section.key === "see");
    const listed = see === undefined ? [] : [...see.images, ...see.subsections.flatMap((part) => part.images)];
    return listed.flatMap((image) => {
      const found = mockups?.images.find((each) => each.file === image.file);
      return found === undefined || !found.present ? [] : [{ source: found.path, alt: image.description === "" ? image.file : image.description }];
    });
  }, [plan, mockups]);

  function prose(text: string, changed: boolean): ReactNode {
    if (text === "") return null;
    if (changed && !text.includes("\n")) return <Text style={[styles.text, styles.changed]}>{inline(text)}</Text>;
    const drawn = <Markdown source={text} theme={theme} fontSize={FONT_SIZE.content} onOpenLink={openLink} wholeIds />;
    return changed ? <View style={styles.changedBlock}>{drawn}</View> : drawn;
  }

  function bullets(items: readonly string[], changed: readonly boolean[] | undefined): ReactNode {
    if (items.length === 0) return null;
    return (
      <View style={styles.bullets}>
        {items.map((item, index) => {
          const green = changed?.[index] === true;
          return (
            <View key={`${index}:${item}`} style={styles.bullet}>
              <Text style={[styles.marker, green ? styles.changed : null]}>•</Text>
              <Text style={[styles.text, styles.bulletText, green ? styles.changed : null]}>{inline(item)}</Text>
            </View>
          );
        })}
      </View>
    );
  }

  function images(list: readonly PlanImage[]): ReactNode {
    if (list.length === 0 || width === null) return null;
    return <MockupStates images={list} mockups={mockups} width={width} wide={wide} gallery={gallery} theme={theme} />;
  }

  function kicker(section: PlanSection): ReactNode {
    return (
      <Text accessibilityRole="header" style={styles.kicker}>
        {section.heading.toUpperCase()}
      </Text>
    );
  }

  function sectionBlock(section: PlanSection): ReactNode {
    const changes = changesOf(section);
    const key = `${plan.sections.indexOf(section)}:${section.heading}`;
    if (section.key === "choices") {
      return (
        <View key={key} style={styles.section}>
          {kicker(section)}
          {prose(section.prose, changes?.prose === true)}
          <ChoicesTable items={section.items} changed={changes?.items} theme={theme} inline={inline} />
        </View>
      );
    }
    if (section.key === "mockups" && mockups !== null) {
      // An older plan's separate list of mockups.
      return (
        <View key={key} style={styles.section}>
          {kicker(section)}
          <MockupList mockups={mockups} theme={theme} />
        </View>
      );
    }
    return (
      <View key={key} style={styles.section}>
        {kicker(section)}
        {prose(section.prose, changes?.prose === true)}
        {bullets(section.items, changes?.items)}
        {images(section.images)}
        {section.subsections.length === 0 ? null : (
          <View style={styles.screens}>
            {section.subsections.map((part, index) => {
              const green = changes?.subsections[index] === true;
              return (
                <View key={`${index}:${part.title}`} style={[styles.screen, green ? styles.changedBlock : null]}>
                  <Text accessibilityRole="header" style={[styles.screenTitle, green ? styles.changed : null]}>
                    {part.title}
                  </Text>
                  {prose(part.prose, false)}
                  {bullets(part.items, undefined)}
                  {images(part.images)}
                </View>
              );
            })}
          </View>
        )}
        {section.key === "proof" ? proof : null}
      </View>
    );
  }

  const goal = byKey("goal");
  const summary = byKey("summary");
  // In the parser's order: What you'll see, then the choices, a high plan's Parts and Risks, then sections the template does not have.
  const middle = plan.sections.filter((section) => section.key === null || !PLACED.has(section.key));
  const outOfScope = byKey("outOfScope");
  const proofSection = byKey("proof");
  const size = byKey("size");
  const closing = [outOfScope, proofSection].filter((section): section is PlanSection => section !== undefined);

  return (
    <View style={styles.page} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
      <View style={styles.top}>
        {eyebrow === null ? null : <Text style={styles.eyebrow}>{eyebrow.toUpperCase()}</Text>}
        {plan.intro === "" ? null : <Markdown source={plan.intro} theme={theme} fontSize={FONT_SIZE.content} onOpenLink={openLink} wholeIds />}
        <ChangesCaption caption={marks?.caption ?? null} theme={theme} />
        {goal === undefined || plan.goal === "" ? null : (
          <Text accessibilityRole="header" style={[styles.headline, marks?.changes.goal === true ? styles.changed : null]}>
            {inline(plan.goal, wide ? FONT_SIZE.display : FONT_SIZE.heading)}
          </Text>
        )}
        {summary === undefined || plan.summary === "" ? null : (
          <Text style={[styles.summary, changesOf(summary)?.prose === true ? styles.changed : null]}>{inline(plan.summary)}</Text>
        )}
      </View>
      {middle.map(sectionBlock)}
      {closing.length === 0 ? null : (
        <View style={styles.pair}>
          {closing.map((section) => (
            <View key={section.heading} style={styles.pairColumn}>
              {sectionBlock(section)}
            </View>
          ))}
        </View>
      )}
      {proofSection === undefined && proof !== null ? (
        <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.kicker}>
            HOW I’LL PROVE IT
          </Text>
          {proof}
        </View>
      ) : null}
      {size === undefined || plan.size === "" ? null : (
        <View style={styles.section}>
          {kicker(size)}
          <Text style={[styles.text, marks?.changes.size === true ? styles.changed : styles.muted]}>{inline(plan.size)}</Text>
        </View>
      )}
    </View>
  );
}

/** The choices as a table: the call (with a "your answer" tag) in the first column, why in the second; stacked on a narrow page. */
function ChoicesTable({
  items,
  changed,
  theme,
  inline,
}: {
  items: readonly string[];
  changed: readonly boolean[] | undefined;
  theme: PluginTheme;
  inline: (text: string, size?: number) => ReactNode;
}) {
  const [width, setWidth] = useState<number | null>(null);
  const stacked = width !== null && width < CHOICES_STACK_BELOW;
  const { colors } = theme;
  const rows = useMemo(() => items.map((item) => choiceRow(splitChoice(item))), [items]);
  if (rows.length === 0) return null;
  const text = { color: colors.foreground, fontSize: FONT_SIZE.content, lineHeight: lineHeightFor(FONT_SIZE.content) };
  return (
    <View
      style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 10, overflow: "hidden", backgroundColor: colors.surface1 }}
      onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
    >
      {rows.map((row, index) => {
        const green = changed?.[index] === true;
        return (
          <View
            key={`${index}:${row.choice}`}
            style={{
              flexDirection: stacked ? "column" : "row",
              gap: stacked ? SPACE.xs : SPACE.lg,
              paddingHorizontal: SPACE.lg,
              paddingVertical: SPACE.md,
              borderTopWidth: index === 0 ? 0 : 1,
              borderTopColor: colors.border,
            }}
          >
            <View style={{ width: stacked ? undefined : CHOICE_COLUMN, gap: SPACE.xs }}>
              <Text style={[text, { fontWeight: "600" }, green ? { color: colors.statusSuccess } : null]}>{inline(row.choice)}</Text>
              {row.yourAnswer ? <YourAnswerTag theme={theme} /> : null}
            </View>
            {row.chosen === "" && row.why === "" ? null : (
              <Text style={[text, { flex: stacked ? undefined : 1, minWidth: 0, color: green ? colors.statusSuccess : colors.foregroundMuted }]}>
                {row.chosen === "" ? null : (
                  // inherits colour: inside the why's Text
                  <Text style={{ fontWeight: "600", color: green ? colors.statusSuccess : colors.foreground }}>
                    {"Default: "}
                    {inline(row.chosen)}
                    {row.why === "" ? "" : ". "}
                  </Text>
                )}
                {row.why === "" ? null : inline(row.why)}
              </Text>
            )}
          </View>
        );
      })}
    </View>
  );
}

/**
 * A screen's mockups, one image per state, each at the width it is drawn for: side by side on a wide
 * page (at most `MOCKUP_MAX_HEIGHT` tall, wrapping when they do not fit), one under another at full
 * width on a phone; each opens full size, its caption under it.
 */
function MockupStates({
  images,
  mockups,
  width,
  wide,
  gallery,
  theme,
}: {
  images: readonly PlanImage[];
  mockups: MockupsView | null;
  width: number;
  wide: boolean;
  gallery: readonly GalleryImage[];
  theme: PluginTheme;
}) {
  const { colors } = theme;
  const gap = SPACE.lg;
  const { each } = mockupColumns(width, images.length, gap);
  const caption = { color: colors.foregroundMuted, fontSize: FONT_SIZE.small, lineHeight: lineHeightFor(FONT_SIZE.small) };
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap, alignItems: "flex-start" }}>
      {images.map((image) => {
        const found = mockups?.images.find((entry) => entry.file === image.file);
        const alt = image.description === "" ? image.file : image.description;
        return (
          <View key={image.file} style={{ width: each, gap: SPACE.xs }}>
            {found !== undefined && found.present ? (
              <ImageThumbnail source={found.path} alt={alt} theme={theme} height={wide ? MOCKUP_MAX_HEIGHT : MOCKUP_FULL_HEIGHT} room={each} set={gallery} index={gallery.findIndex((entry) => entry.source === found.path)} />
            ) : mockups !== null ? (
              <View style={{ borderWidth: 1, borderColor: colors.border, borderRadius: 8, padding: SPACE.md }}>
                <Text style={{ color: colors.statusDanger, fontSize: FONT_SIZE.caption }}>missing: {image.file}</Text>
              </View>
            ) : null}
            <Text style={caption}>{alt}</Text>
          </View>
        );
      })}
    </View>
  );
}
