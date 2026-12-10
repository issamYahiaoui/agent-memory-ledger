# LongMemEval recall report

Dataset `longmemeval_s_cleaned.json` (sha256 `d6f21ea9d60a0d56…`), first 10 non-abstention questions per type: 60 questions, 14549 memories (one per user turn).
Embedder `hashing-256`, commit `f2bdbfc`, 2026-12-10T06:36:47.378Z.

| Level | Recall_all@5 | Recall_any@5 | NDCG@5 | Recall_all@10 | Recall_any@10 | NDCG@10 |
|---|---|---|---|---|---|---|
| session | 46.7% | 63.3% | 45.0% | 53.3% | 68.3% | 46.7% |
| turn | 38.3% | 60.0% | 43.4% | 46.7% | 66.7% | 46.2% |

Recall latency over 60 questions (embedding the query included): p50 1595.9 ms, p95 2288.8 ms.

## By question type (session level, k = 5)

| Type | Questions | Recall_all@5 | Recall_any@5 |
|---|---|---|---|
| knowledge-update | 10 | 70.0% | 100.0% |
| multi-session | 10 | 70.0% | 90.0% |
| single-session-assistant | 10 | 0.0% | 0.0% |
| single-session-preference | 10 | 30.0% | 30.0% |
| single-session-user | 10 | 90.0% | 90.0% |
| temporal-reasoning | 10 | 20.0% | 70.0% |

## Per question

| Question | Type | Memories | all@5 | any@5 | all@10 | Evidence sessions | Top sessions |
|---|---|---|---|---|---|---|---|
| `01493427` How many new postcards have I added to my collection since I started collecting  | knowledge-update | 242 | ✓ | ✓ | ✓ | answer_a7b44747_1, answer_a7b44747_2 | answer_a7b44747_2, answer_a7b44747_1, noans_a7b44747_2, ultrachat_155963, 077f7bcb_3 |
| `031748ae` How many engineers do I lead when I just started my new role as Senior Software  | knowledge-update | 246 | ✓ | ✓ | ✓ | answer_8748f791_1, answer_8748f791_2 | 6a747f2e, answer_8748f791_2, answer_8748f791_1, sharegpt_BvuMJIh_0, d0488050 |
| `06db6396` How many projects have I completed since starting painting classes? | knowledge-update | 240 | ✓ | ✓ | ✓ | answer_da72b1b4_1, answer_da72b1b4_2 | answer_da72b1b4_2, answer_da72b1b4_1, noans_da72b1b4_1, 8235b87d, 9bb51452_2 |
| `07741c44` Where do I initially keep my old sneakers? | knowledge-update | 254 | ✗ | ✓ | ✗ | answer_7e9ad7b4_1, answer_7e9ad7b4_2 | noans_7e9ad7b4_2, sharegpt_UGg8d44_4, answer_7e9ad7b4_2, 82e27408_2, ultrachat_55395 |
| `07741c45` Where do I currently keep my old sneakers? | knowledge-update | 261 | ✓ | ✓ | ✓ | answer_7e9ad7b4_1, answer_7e9ad7b4_2 | noans_7e9ad7b4_2, noans_7e9ad7b4_1, answer_7e9ad7b4_1, d0fc2426, answer_7e9ad7b4_2 |
| `08e075c7` How long have I been using my Fitbit Charge 3? | knowledge-update | 241 | ✗ | ✓ | ✗ | answer_cdbe2250_1, answer_cdbe2250_2 | answer_cdbe2250_2, sharegpt_JN62GY0_0, 9037e55b, noans_cdbe2250_2, ultrachat_17242 |
| `0977f2af` What new kitchen gadget did I invest in before getting the Air Fryer? | knowledge-update | 239 | ✗ | ✓ | ✗ | answer_3bf5b73b_1, answer_3bf5b73b_2 | f115a3db_1, 2d8a12f3, 6e4930a9_1, answer_3bf5b73b_2, 809cbce9_3 |
| `0ddfec37` How many autographed baseballs have I added to my collection in the first three  | knowledge-update | 239 | ✓ | ✓ | ✓ | answer_a22b654d_1, answer_a22b654d_2 | answer_a22b654d_2, noans_a22b654d_2, sharegpt_h0fDljQ_12, 8fa624b2_9, answer_a22b654d_1 |
| `0e4e4c46` What is my current highest score in Ticket to Ride? | knowledge-update | 239 | ✓ | ✓ | ✓ | answer_f2f998c7_1, answer_f2f998c7_2 | answer_f2f998c7_2, noans_f2f998c7_1, answer_f2f998c7_1, 17822471, debc34d7_1 |
| `0f05491a` How many stars do I need to reach the gold level on my Starbucks Rewards app? | knowledge-update | 242 | ✓ | ✓ | ✓ | answer_d6d2eba8_1, answer_d6d2eba8_2 | noans_d6d2eba8_2, noans_d6d2eba8_1, answer_d6d2eba8_1, answer_d6d2eba8_2, ultrachat_224967 |
| `00ca467f` How many doctor's appointments did I go to in March? | multi-session | 243 | ✗ | ✗ | ✗ | answer_39900a0a_3, answer_39900a0a_2, answer_39900a0a_1 | noans_39900a0a_3, ultrachat_110992, 36828c66_1, ultrachat_209458, ultrachat_46060 |
| `0100672e` How much did I spend on each coffee mug for my coworkers? | multi-session | 241 | ✓ | ✓ | ✓ | answer_35c9798c_2, answer_35c9798c_1 | answer_35c9798c_1, answer_35c9798c_2, sharegpt_BvuMJIh_81, noans_35c9798c_1, e2c16483_4 |
| `078150f1` How much more money did I raise than my initial goal in the charity cycling even | multi-session | 274 | ✓ | ✓ | ✓ | answer_254d8b09_1, answer_254d8b09_2 | answer_254d8b09_2, answer_254d8b09_1, noans_254d8b09_2, ultrachat_276164, 4374f9a6_4 |
| `099778bb` What percentage of leadership positions do women hold in the my company? | multi-session | 231 | ✓ | ✓ | ✓ | answer_80d6d664_2, answer_80d6d664_1 | noans_80d6d664_1, answer_80d6d664_1, answer_80d6d664_2, sharegpt_s1I3UkG_0, 33877350_2 |
| `09ba9854` How much will I save by taking the train from the airport to my hotel instead of | multi-session | 239 | ✓ | ✓ | ✓ | answer_96c743d0_2, answer_96c743d0_1 | answer_96c743d0_2, answer_96c743d0_1, noans_96c743d0_2, noans_96c743d0_1, 8682e696_2 |
| `0a995998` How many items of clothing do I need to pick up or return from a store? | multi-session | 242 | ✗ | ✓ | ✗ | answer_afa9873b_2, answer_afa9873b_3, answer_afa9873b_1 | answer_afa9873b_1, answer_afa9873b_3, noans_afa9873b_2, ultrachat_428050, sharegpt_U3S02iq_0 |
| `0ea62687` How much more miles per gallon was my car getting a few months ago compared to n | multi-session | 227 | ✓ | ✓ | ✓ | answer_dc5e537d_1, answer_dc5e537d_2 | answer_dc5e537d_1, noans_dc5e537d_2, 92ee65e1, 988c6b0e, answer_dc5e537d_2 |
| `10d9b85a` How many days did I spend attending workshops, lectures, and conferences in Apri | multi-session | 232 | ✓ | ✓ | ✓ | answer_e0585cb5_2, answer_e0585cb5_1 | answer_e0585cb5_2, answer_e0585cb5_1, 868d75a8, ebe3b6bf_1, ultrachat_216328 |
| `1192316e` What is the total time it takes I to get ready and commute to work? | multi-session | 233 | ✗ | ✓ | ✓ | answer_e184e4c3_2, answer_e184e4c3_1 | answer_e184e4c3_2, ultrachat_243091, 6cd7234e_2, 7708ddaf_1, sharegpt_5HGh4Yy_0 |
| `129d1232` How much money did I raise in total through all the charity events I participate | multi-session | 225 | ✓ | ✓ | ✓ | answer_1de862d6_1, answer_1de862d6_3, answer_1de862d6_2 | answer_1de862d6_3, answer_1de862d6_1, answer_1de862d6_2, noans_1de862d6_2, 0338349d_1 |
| `0e5e2d1a` I wanted to follow up on our previous conversation about binaural beats for anxi | single-session-assistant | 223 | ✗ | ✗ | ✗ | answer_ultrachat_113156 | noans_ultrachat_113156, sharegpt_rBcRfby_0, 147ab7e9_7, sharegpt_btv4SkQ_0, 7a3e3e31_1 |
| `1568498a` I'm looking back at our previous chess game and I was wondering, what was the mo | single-session-assistant | 237 | ✗ | ✗ | ✗ | answer_sharegpt_d6JJiqH_76 | f964cea3_1, 71e0db57, 1446e268_1, 1fef8ffe_1, bbbb4bd2 |
| `16c90bf4` I'm looking back at our previous conversation about the Seco de Cordero recipe f | single-session-assistant | 253 | ✗ | ✗ | ✗ | answer_ultrachat_294807 | 101636c0_1, da1797c4_2, noans_ultrachat_294807, ultrachat_318303, 1c177942_1 |
| `18dcd5a5` I'm going back to our previous chat about the Lost Temple of the Djinn one-shot. | single-session-assistant | 248 | ✗ | ✗ | ✗ | answer_sharegpt_hn3IS1q_0 | ultrachat_198366, 9844f740, sharegpt_mXYr1Gy_0, 48a72204_3, 684b7e56 |
| `1903aded` I think we discussed work from home jobs for seniors earlier. Can you remind me  | single-session-assistant | 241 | ✗ | ✗ | ✗ | answer_sharegpt_hA7AkP3_0 | noans_sharegpt_hA7AkP3_0, sharegpt_emE20LI_0, 9f8c432e_2, a46d10a2_2, 9b4c070c |
| `1b9b7252` I wanted to follow up on our previous conversation about mindfulness techniques. | single-session-assistant | 231 | ✗ | ✗ | ✗ | answer_ultrachat_115151 | noans_ultrachat_115151, d3cc5bdc_4, af4d4ecd_6, sharegpt_fUrzIST_0, 3abaa836 |
| `1d4da289` I was thinking about our previous conversation about data privacy and security.  | single-session-assistant | 250 | ✗ | ✗ | ✗ | answer_ultrachat_348449 | 4cd929f8_1, sharegpt_qktLFWS_21, 149e026c_1, 76e56e2c_1, sharegpt_eVmxjQZ_0 |
| `1de5cff2` I was going through our previous conversation about high-end fashion brands, and | single-session-assistant | 236 | ✗ | ✗ | ✗ | answer_ultrachat_440262 | noans_ultrachat_440262, 32833e0b_1, c14dbe17, 898ce7a5_1, ultrachat_309360 |
| `28bcfaac` I'm going back to our previous conversation about music theory. You mentioned so | single-session-assistant | 248 | ✗ | ✗ | ✗ | answer_ultrachat_446979 | noans_ultrachat_446979, a27a2811, db09198b, 8d410160, 989ad9e6_3 |
| `2bf43736` I was going through our previous chat and I wanted to clarify something about th | single-session-assistant | 237 | ✗ | ✗ | ✗ | answer_sharegpt_2kpncbX_13 | noans_sharegpt_2kpncbX_13, 8897a2e5, ultrachat_322823, fa858208_2, 16c3be68_1 |
| `06878be2` Can you suggest some accessories that would complement my current photography se | single-session-preference | 218 | ✓ | ✓ | ✓ | answer_555dfb94 | noans_555dfb94, ultrachat_31347, ultrachat_556731, 3e9fce53_1, answer_555dfb94 |
| `06f04340` What should I serve for dinner this weekend with my homegrown ingredients? | single-session-preference | 249 | ✗ | ✗ | ✗ | answer_92d5f7cd | 6e6fbb6b, cf543226_2, ultrachat_423867, sharegpt_mrZ90jA_33, 14f9ee3c |
| `07b6f563` Can you suggest some useful accessories for my phone? | single-session-preference | 260 | ✗ | ✗ | ✓ | answer_d03098f9 | 0ac1a6f9_2, 6af947bf_1, ultrachat_573623, 66ab6260, noans_d03098f9 |
| `09d032c9` I've been having trouble with the battery life on my phone lately. Any tips? | single-session-preference | 239 | ✗ | ✗ | ✗ | answer_b10dce5e | 87e8ec02, 1fe34a92, d3971322_1, 21ef2d05_1, 612e23f1 |
| `0a34ad58` I’m a bit anxious about getting around Tokyo. Do you have any helpful tips? | single-session-preference | 242 | ✗ | ✗ | ✗ | answer_cebb7159 | 90342357_3, 9ca2a195_1, 8f589040_3, ultrachat_395652, dd3d8e73_1 |
| `0edc2aef` Can you suggest a hotel for my upcoming trip to Miami? | single-session-preference | 236 | ✗ | ✗ | ✓ | answer_d586e9cd | noans_d586e9cd, sharegpt_pc6mFD7_39, 6a747f2e, sharegpt_AsgRx0A_0, 8464304d_2 |
| `195a1a1b` Can you suggest some activities that I can do in the evening? | single-session-preference | 257 | ✓ | ✓ | ✓ | answer_6dc4305e | ultrachat_396124, noans_6dc4305e, ultrachat_576932, cc50c6a9, answer_6dc4305e |
| `1a1907b4` I've been thinking about making a cocktail for an upcoming get-together, but I'm | single-session-preference | 264 | ✗ | ✗ | ✗ | answer_719502eb | 3dced3e9_1, 78dbd237, ae77c245, e42e7876_5, 65b01f7c |
| `1c0ddc50` Can you suggest some activities I can do during my commute to work? | single-session-preference | 270 | ✗ | ✗ | ✗ | answer_8da8c7e0 | a0aa5035, sharegpt_fVpT6Aa_35, ultrachat_56046, af35c345, b33e89b5_1 |
| `1d4e3b97` I noticed my bike seems to be performing even better during my Sunday group ride | single-session-preference | 235 | ✓ | ✓ | ✓ | answer_e6b6353d | ultrachat_50497, answer_e6b6353d, 0936dd0c_3, ecb24dd8_2, noans_e6b6353d |
| `001be529` How long did I wait for the decision on my asylum application? | single-session-user | 255 | ✓ | ✓ | ✓ | answer_530960c1 | answer_530960c1, 9becef17_3, de877349, sharegpt_MtrF4Lm_0, ultrachat_203993 |
| `0862e8bf` What is the name of my cat? | single-session-user | 243 | ✓ | ✓ | ✓ | answer_c6fd8ebd | noans_c6fd8ebd, answer_c6fd8ebd, sharegpt_G8j6c8J_23, sharegpt_3BkB8g5_0, ultrachat_357044 |
| `118b2229` How long is my daily commute to work? | single-session-user | 241 | ✓ | ✓ | ✓ | answer_40a90d51 | answer_40a90d51, noans_40a90d51, ultrachat_88420, 7d8b5834_1, 79f74d4e_1 |
| `15745da0` How long have I been collecting vintage cameras? | single-session-user | 235 | ✓ | ✓ | ✓ | answer_586de428 | 07d33eaa, answer_586de428, noans_586de428, sharegpt_f28uI6i_0, 768544e1 |
| `19b5f2b3` How long was I in Japan for? | single-session-user | 239 | ✓ | ✓ | ✓ | answer_5ff494b9 | noans_5ff494b9, cf530425_2, ultrachat_268389, answer_5ff494b9, ultrachat_440262 |
| `1e043500` What is the name of the playlist I created on Spotify? | single-session-user | 253 | ✓ | ✓ | ✓ | answer_3e012175 | answer_3e012175, sharegpt_bph7DTk_7, sharegpt_6QUDIXG_24, ultrachat_113492, ultrachat_149462 |
| `1faac195` Where does my sister Emily live? | single-session-user | 246 | ✓ | ✓ | ✓ | answer_d01949bf | answer_d01949bf, d2905eb6_2, bcf6953d_3, sharegpt_koRE8H2_0, 48d385f0_1 |
| `21436231` How many largemouth bass did I catch on my fishing trip to Lake Michigan? | single-session-user | 254 | ✓ | ✓ | ✓ | answer_1e6d4567 | noans_1e6d4567, answer_1e6d4567, b307196d, ultrachat_236469, ultrachat_115100 |
| `25e5aa4f` Where did I complete my Bachelor's degree in Computer Science? | single-session-user | 252 | ✗ | ✗ | ✗ | answer_986de8c3 | noans_986de8c3, d22ef93f, 1de862d6_2, 48f804a3, ee693d64_2 |
| `29f2956b` How much time do I dedicate to practicing guitar every day? | single-session-user | 247 | ✓ | ✓ | ✓ | answer_7cc5362f | answer_7cc5362f, 90f7041a_3, eb0d8dc1_5, noans_7cc5362f, sharegpt_jZOf9E5_0 |
| `08f4fc43` How many days had passed between the Sunday mass at St. Mary's Church and the As | temporal-reasoning | 239 | ✗ | ✓ | ✗ | answer_6ea1541e_2, answer_6ea1541e_1 | answer_6ea1541e_1, sharegpt_iR0IT8N_0, sharegpt_8HDT3fb_0, sharegpt_tSDixDM_0, ultrachat_444535 |
| `0bb5a684` How many days before the team meeting I was preparing for did I attend the works | temporal-reasoning | 228 | ✓ | ✓ | ✓ | answer_e936197f_1, answer_e936197f_2 | answer_e936197f_1, noans_e936197f_1, answer_e936197f_2, 826d51da_3, d794dec9_2 |
| `0bc8ad92` How many months have passed since I last visited a museum with a friend? | temporal-reasoning | 218 | ✗ | ✗ | ✗ | answer_f4ea84fb_3, answer_f4ea84fb_2, answer_f4ea84fb_1 | ultrachat_349938, sharegpt_9oSrWUg_5, a268827b_2, sharegpt_3xB7vJ2_6, noans_f4ea84fb_3 |
| `0bc8ad93` I mentioned visiting a museum two months ago. Did I visit with a friend or not? | temporal-reasoning | 240 | ✗ | ✗ | ✗ | answer_f4ea84fc_3, answer_f4ea84fc_2, answer_f4ea84fc_1 | noans_f4ea84fc_1, 1ed3ccc8, 7285299a_2, ultrachat_506730, ultrachat_260376 |
| `0db4c65d` How many days had passed since I finished reading 'The Seven Husbands of Evelyn  | temporal-reasoning | 229 | ✗ | ✓ | ✓ | answer_b9e32ff8_1, answer_b9e32ff8_2 | answer_b9e32ff8_2, noans_b9e32ff8_2, noans_b9e32ff8_1, sharegpt_S0mG9La_54, bf5bfb7b_2 |
| `2a1811e2` How many days had passed between the Hindu festival of Holi and the Sunday mass  | temporal-reasoning | 237 | ✗ | ✓ | ✗ | answer_1cc3cd0c_1, answer_1cc3cd0c_2 | answer_1cc3cd0c_2, noans_1cc3cd0c_2, 3fd1a1e8_1, sharegpt_QIzKKwQ_0, sharegpt_L9l8Ic3_0 |
| `2c63a862` How many days did it take for me to find a house I loved after starting to work  | temporal-reasoning | 262 | ✗ | ✗ | ✗ | answer_d39b7977_1, answer_d39b7977_2 | 33baaaab_1, noans_d39b7977_2, noans_d39b7977_1, ultrachat_189628, 64eea322_1 |
| `2ebe6c90` How many days did it take me to finish 'The Nightingale' by Kristin Hannah? | temporal-reasoning | 240 | ✓ | ✓ | ✓ | answer_c9d35c00_1, answer_c9d35c00_2 | answer_c9d35c00_2, answer_c9d35c00_1, noans_c9d35c00_1, ultrachat_243955, noans_c9d35c00_2 |
| `2ebe6c92` Which book did I finish a week ago? | temporal-reasoning | 242 | ✗ | ✓ | ✗ | answer_c9d35c00_1, answer_c9d35c00_2 | noans_c9d35c00_2, 1ba79ea8_1, answer_c9d35c00_2, b30a47be_2, fb12b750_2 |
| `370a8ff4` How many weeks had passed since I recovered from the flu when I went on my 10th  | temporal-reasoning | 245 | ✗ | ✓ | ✗ | answer_61d1be50_1, answer_61d1be50_2 | noans_61d1be50_1, 2b4eaee0_1, answer_61d1be50_2, 21a51dee_2, 9f8fa5e4_5 |
