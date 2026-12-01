import type { SpeechPlugin } from "../../creature/brain/speechProtocol";
import type { MessageKey } from "../../i18n/messages";

type PluginGuide = {
  name: MessageKey;
  /** What Jev does with it, what it never does, and its limit. */
  does: MessageKey;
  doesNot: MessageKey;
  limit: MessageKey;
  /** Names the group of examples for screen readers. */
  examplesLabel: MessageKey;
  /** Sentences that use the plugin; tapping one sends it to Jev. The first one is Home's suggestion. */
  examples: readonly [MessageKey, ...MessageKey[]];
};

/** How each plugin explains itself, shared by Ajustes › Plugins and Home's suggestions. */
export const PLUGIN_GUIDE: Record<SpeechPlugin, PluginGuide> = {
  github: {
    name: "pluginGithub",
    does: "pluginGithubDoes",
    doesNot: "pluginGithubDoesNot",
    limit: "pluginGithubLimit",
    examplesLabel: "pluginGithubExamples",
    examples: ["pluginGithubExample1", "pluginGithubExample2", "pluginGithubExample3"],
  },
  whatsapp: {
    name: "pluginWhatsapp",
    does: "pluginWhatsappDoes",
    doesNot: "pluginWhatsappDoesNot",
    limit: "pluginWhatsappLimit",
    examplesLabel: "pluginWhatsappExamples",
    examples: ["pluginWhatsappExample1", "pluginWhatsappExample2"],
  },
};

/** Home's suggestions: the first example of each plugin that is on, then a general one. */
export function homeSuggestions(plugins: Record<SpeechPlugin, boolean>): MessageKey[] {
  const fromPlugins = (Object.keys(PLUGIN_GUIDE) as SpeechPlugin[]).filter(plugin => plugins[plugin]).map(plugin => PLUGIN_GUIDE[plugin].examples[0]);
  return [...fromPlugins, "suggestGeneral"];
}
