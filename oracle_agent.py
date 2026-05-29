# v0.2.17
# { "Depends": "py-genlayer:1jb45aa8ynh2a9c9xn3b7qqh8sm5q93hwfp7jqmwsfhh8jpz09h6" }

from genlayer import *
import json


class OracleAgent(gl.Contract):
    """
    GenLayer Oracle Agent

    What it does:
    - User submits X handle, display name, and selected Discord roles.
    - GenLayer AI generates:
        - assigned oracle role/name
        - power
        - quirk
        - lore
    - The result is stored on-chain.
    - Frontend can read the saved oracle profile later.
    """

    total_classifications: u64
    profiles: TreeMap[str, str]

    def __init__(self):
        self.total_classifications = 0

    @gl.public.view
    def get_stats(self) -> dict:
        return {
            "total_classifications": int(self.total_classifications)
        }

    @gl.public.view
    def get_profile(self, profile_key: str) -> str:
        """
        Frontend calls this to read a saved oracle profile.

        profile_key can be:
        - wallet address from frontend
        - or lowercase X handle
        - or any unique id your frontend chooses
        """
        return self.profiles.get(profile_key, "null")

    @gl.public.view
    def has_profile(self, profile_key: str) -> bool:
        return profile_key in self.profiles

    @gl.public.write
    def classify_agent(
        self,
        profile_key: str,
        handle: str,
        display_name: str,
        roles: str
    ) -> str:
        """
        Frontend calls this when user clicks generate/classify.

        profile_key:
        - pass the connected wallet address, or
        - pass handle.lower(), if you want one profile per X handle.

        roles:
        - pass selected Discord roles as a comma-separated string.
        Example:
        "Builder, Meme Lord, Validator, Community"
        """

        if profile_key in self.profiles:
            return self.profiles[profile_key]

        def nondet() -> str:
            prompt = (
                "You are the GenLayer Oracle on the blockchain.\n"
                "Your job is to classify a GenLayer community member into a funny, meme-worthy oracle profile.\n\n"
                "User information:\n"
                f"X handle: {handle}\n"
                f"Display name: {display_name}\n"
                f"Discord roles: {roles}\n\n"
                "Rules:\n"
                "- The assigned role/name must be based mainly on the Discord roles.\n"
                "- The result should feel like a GenLayer community identity card.\n"
                "- Use GenLayer-native concepts where useful: Intelligent Contracts, validators, Optimistic Democracy, consensus, prompts, agents, oracle, GenVM, lore, chaos, receipts.\n"
                "- Keep it funny, but not insulting.\n"
                "- Do not mention that you are an AI model.\n"
                "- Return ONLY valid JSON.\n"
                "- No markdown.\n"
                "- No code block.\n\n"
                "Return exactly this JSON shape:\n"
                "{"
                "\"role\":\"2-4 word oracle title\","
                "\"power\":\"1 sentence special ability\","
                "\"quirk\":\"1 funny flaw\","
                "\"lore\":\"2 sentence backstory\""
                "}"
            )

            result = gl.nondet.exec_prompt(prompt)
            result = result.replace("```json", "").replace("```", "").strip()

            parsed = json.loads(result)

            cleaned = {
                "role": str(parsed.get("role", "")),
                "power": str(parsed.get("power", "")),
                "quirk": str(parsed.get("quirk", "")),
                "lore": str(parsed.get("lore", ""))
            }

            return json.dumps(cleaned, sort_keys=True)

        raw = gl.eq_principle.prompt_comparative(
            nondet,
            "Both outputs must be valid JSON with the same keys (role, power, quirk, lore) "
            "and describe the same community member with similar themes — exact wording may differ.",
        )

        parsed = json.loads(raw)

        final_profile = {
            "profile_key": profile_key,
            "handle": handle,
            "display_name": display_name,
            "roles": roles,
            "role": parsed["role"],
            "power": parsed["power"],
            "quirk": parsed["quirk"],
            "lore": parsed["lore"]
        }

        stored = json.dumps(final_profile, sort_keys=True)

        self.profiles[profile_key] = stored
        self.total_classifications += 1

        return stored
