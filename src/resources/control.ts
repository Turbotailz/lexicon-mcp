import { apiPost } from "../client.js";
import type { LexiconResponse } from "../types.js";

/**
 * `action` stays a free string so control actions added after this build keep working.
 * Ghost Curator actions arrived in Lexicon v1.12.4.
 * `release` arrived in Lexicon 1.12.11.
 * Lexicon renamed Direct2Cdj_* to DeckConnect_*.
 */
export const controlToolDescription = `Run a Lexicon control action (POST /v1/control). Requires LEXICON_MCP_ALLOW_WRITES=1.

\`action\` is any control action name, including actions added in later Lexicon versions. Lexicon rejects an unknown action with error code 5. An action that needs a selection or a loaded track does nothing and still returns 200.

\`release\` (Lexicon 1.12.11) ends a press-and-hold action. MusicPlayer_Cue and MusicPlayer_Hotcue play from the cue while held, then return to it. Send the press, then the same action and parameters with release true when the button is let go. Without a release the cue keeps playing until the same action is sent again. A release with nothing held does nothing.

Examples: Incoming_SelectedDone, Application_SetRating (parameters.amount 0-5), Application_Tags_AddShortcut (parameters.amount 1-20), MusicPlayer_Load (parameters.id), AudioAnalyzer_Analyze (parameters.trackIds), MusicPlayer_Cue with release true.

Preview: MusicPlayer_PreviewSelected plays the track selected in the track browser from the start (the Beatport table starts at the preview sample) for the Preview duration, and pauses the Lexicon player without loading the track. MusicPlayer_StopPreview stops that preview.

MusicPlayer_ResetCueWithCueTemplate deletes the cue with the cue template's name and sets it again at the current position, in the same slot (or sets a new cue). parameters.index starts at 0. MusicPlayer_ResetCueWithCueTemplate1 through MusicPlayer_ResetCueWithCueTemplate16 are the shortcuts.

DeckConnect (these actions used to be named Direct2Cdj; use DeckConnect):
- DeckConnect_LoadDeck — parameters.deckNumber starting at 1 (a DeckConnect player, or a deck of the DJ app Ghost Curator follows). Nothing happens when the deck bar has no such deck. DeckConnect_LoadDeck1 through DeckConnect_LoadDeck8 are shortcuts
- DeckConnect_LoadEmptyDeck — loads the Lexicon player track onto the first DeckConnect player that is not playing
- DeckConnect_FindDeckTrack — shows that deck's track in the track browser and selects it. parameters.deckNumber starting at 1. Nothing happens for an empty deck or a track that is not in the library. DeckConnect_FindDeckTrack1 through DeckConnect_FindDeckTrack8 are shortcuts

Ghost Curator (Lexicon v1.12.4). A name ending in a number is a shortcut for the same action with that parameter: GhostCurator_SelectDeck1 selects deck 1, GhostCurator_SetMinRating0 turns the rating rule off, GhostCurator_SetEnergyDirection_Up sets direction Up.
- GhostCurator_ToggleFollow, GhostCurator_ToggleOverlay, GhostCurator_RollDice — no parameters
- GhostCurator_UseSuggestion1, GhostCurator_UseSuggestion2, GhostCurator_UseSuggestion3
- GhostCurator_SelectDeck — parameters.deckNumber, the deck number in the DJ app or player starting at 1. Nothing happens when that deck is not followed
- GhostCurator_SelectDeck1, GhostCurator_SelectDeck2, GhostCurator_SelectDeck3, GhostCurator_SelectDeck4
- GhostCurator_NextDeck, GhostCurator_PreviousDeck — select the next or previous deck, wrapping around
- GhostCurator_SetEnergyDirection — parameters.direction: Any, Up, Flat, or Down
- GhostCurator_SetEnergyDirection_Up, GhostCurator_SetEnergyDirection_Flat, GhostCurator_SetEnergyDirection_Down, GhostCurator_SetEnergyDirection_Any
- GhostCurator_SetMinRating — parameters.amount from 0 to 5, where 0 switches the rating rule off
- GhostCurator_SetMinRating0, GhostCurator_SetMinRating1, GhostCurator_SetMinRating2, GhostCurator_SetMinRating3, GhostCurator_SetMinRating4, GhostCurator_SetMinRating5
- GhostCurator_SwitchMode — optional parameters.mode: manual (My rules) or crowd (DJ picks). Omit mode to switch to the other one. DJ picks asks to share your library first if you have not
- GhostCurator_ToggleQuickTag — parameters.tagId, the tag ID
- GhostCurator_LoadSuggestion — parameters.index (starting at 0) and parameters.deckNumber (the deck number, starting at 1)`;

export async function runControl(
  action: string,
  parameters?: Record<string, unknown>,
  release?: boolean,
): Promise<LexiconResponse<unknown>> {
  const body: Record<string, unknown> = { action };
  if (parameters !== undefined) body.parameters = parameters;
  if (release !== undefined) body.release = release;
  return apiPost("/v1/control", body);
}
