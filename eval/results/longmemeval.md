# LongMemEval recall report

Dataset `longmemeval_s_cleaned.json` (sha256 `d6f21ea9d60a0d56…`), first 10 non-abstention questions per type: 60 questions, 14549 memories (one per user turn).
Embedder `hashing-256`, commit `4e34a80`, 2026-12-01T14:02:24.676Z.

| Level | Recall_all@5 | Recall_any@5 | NDCG@5 | Recall_all@10 | Recall_any@10 | NDCG@10 |
|---|---|---|---|---|---|---|
| session | 46.7% | 58.3% | 45.6% | 58.3% | 71.7% | 49.0% |
| turn | 41.7% | 58.3% | 44.9% | 50.0% | 68.3% | 48.1% |

Recall latency over 60 questions (embedding the query included): p50 137.5 ms, p95 176.4 ms.

## By question type (session level, k = 5)

| Type | Questions | Recall_all@5 | Recall_any@5 |
|---|---|---|---|
| knowledge-update | 10 | 80.0% | 100.0% |
| multi-session | 10 | 80.0% | 90.0% |
| single-session-assistant | 10 | 0.0% | 0.0% |
| single-session-preference | 10 | 10.0% | 10.0% |
| single-session-user | 10 | 80.0% | 80.0% |
| temporal-reasoning | 10 | 30.0% | 70.0% |

## Per question

| Question | Type | Memories | all@5 | any@5 | all@10 | Evidence sessions | Top sessions |
|---|---|---|---|---|---|---|---|
| `01493427` How many new postcards have I added to my collection since I started collecting  | knowledge-update | 242 | ✓ | ✓ | ✓ | answer_a7b44747_1, answer_a7b44747_2 | answer_a7b44747_2, answer_a7b44747_1, noans_a7b44747_2, ultrachat_155963, 726d54e9_1 |
| `031748ae` How many engineers do I lead when I just started my new role as Senior Software  | knowledge-update | 246 | ✓ | ✓ | ✓ | answer_8748f791_1, answer_8748f791_2 | answer_8748f791_1, noans_8748f791_1, answer_8748f791_2, 6a747f2e, 70764af1_4 |
| `06db6396` How many projects have I completed since starting painting classes? | knowledge-update | 240 | ✓ | ✓ | ✓ | answer_da72b1b4_1, answer_da72b1b4_2 | answer_da72b1b4_1, noans_da72b1b4_1, answer_da72b1b4_2, 84d7650f_2, 57144028_1 |
| `07741c44` Where do I initially keep my old sneakers? | knowledge-update | 254 | ✗ | ✓ | ✓ | answer_7e9ad7b4_1, answer_7e9ad7b4_2 | noans_7e9ad7b4_1, noans_7e9ad7b4_2, answer_7e9ad7b4_1, d1d6b55b_1, sharegpt_CEWG2XW_0 |
| `07741c45` Where do I currently keep my old sneakers? | knowledge-update | 261 | ✓ | ✓ | ✓ | answer_7e9ad7b4_1, answer_7e9ad7b4_2 | noans_7e9ad7b4_1, noans_7e9ad7b4_2, answer_7e9ad7b4_1, d0fc2426, answer_7e9ad7b4_2 |
| `08e075c7` How long have I been using my Fitbit Charge 3? | knowledge-update | 241 | ✓ | ✓ | ✓ | answer_cdbe2250_1, answer_cdbe2250_2 | answer_cdbe2250_2, answer_cdbe2250_1, sharegpt_JN62GY0_0, 25b3e36c_1, 77827bdf |
| `0977f2af` What new kitchen gadget did I invest in before getting the Air Fryer? | knowledge-update | 239 | ✗ | ✓ | ✗ | answer_3bf5b73b_1, answer_3bf5b73b_2 | f115a3db_1, ultrachat_68487, sharegpt_n3MgsgL_0, answer_3bf5b73b_2, 809cbce9_3 |
| `0ddfec37` How many autographed baseballs have I added to my collection in the first three  | knowledge-update | 239 | ✓ | ✓ | ✓ | answer_a22b654d_1, answer_a22b654d_2 | answer_a22b654d_1, answer_a22b654d_2, noans_a22b654d_2, sharegpt_UyBTuTv_0, 2878574e |
| `0e4e4c46` What is my current highest score in Ticket to Ride? | knowledge-update | 239 | ✓ | ✓ | ✓ | answer_f2f998c7_1, answer_f2f998c7_2 | answer_f2f998c7_2, noans_f2f998c7_1, answer_f2f998c7_1, 17822471, debc34d7_1 |
| `0f05491a` How many stars do I need to reach the gold level on my Starbucks Rewards app? | knowledge-update | 242 | ✓ | ✓ | ✓ | answer_d6d2eba8_1, answer_d6d2eba8_2 | noans_d6d2eba8_1, noans_d6d2eba8_2, answer_d6d2eba8_1, answer_d6d2eba8_2, 1b205d70_2 |
| `00ca467f` How many doctor's appointments did I go to in March? | multi-session | 243 | ✗ | ✗ | ✗ | answer_39900a0a_3, answer_39900a0a_2, answer_39900a0a_1 | noans_39900a0a_3, ultrachat_110992, 36828c66_1, ultrachat_209458, ultrachat_46060 |
| `0100672e` How much did I spend on each coffee mug for my coworkers? | multi-session | 241 | ✓ | ✓ | ✓ | answer_35c9798c_2, answer_35c9798c_1 | answer_35c9798c_1, answer_35c9798c_2, sharegpt_BvuMJIh_81, b167a4a8, noans_35c9798c_1 |
| `078150f1` How much more money did I raise than my initial goal in the charity cycling even | multi-session | 274 | ✓ | ✓ | ✓ | answer_254d8b09_1, answer_254d8b09_2 | answer_254d8b09_1, answer_254d8b09_2, noans_254d8b09_2, aba63dc6_1, ultrachat_276164 |
| `099778bb` What percentage of leadership positions do women hold in the my company? | multi-session | 231 | ✓ | ✓ | ✓ | answer_80d6d664_2, answer_80d6d664_1 | noans_80d6d664_1, answer_80d6d664_1, answer_80d6d664_2, noans_80d6d664_2, sharegpt_s1I3UkG_0 |
| `09ba9854` How much will I save by taking the train from the airport to my hotel instead of | multi-session | 239 | ✓ | ✓ | ✓ | answer_96c743d0_2, answer_96c743d0_1 | answer_96c743d0_2, answer_96c743d0_1, noans_96c743d0_2, noans_96c743d0_1, 8682e696_2 |
| `0a995998` How many items of clothing do I need to pick up or return from a store? | multi-session | 242 | ✗ | ✓ | ✗ | answer_afa9873b_2, answer_afa9873b_3, answer_afa9873b_1 | answer_afa9873b_1, answer_afa9873b_3, noans_afa9873b_2, ultrachat_428050, sharegpt_U3S02iq_0 |
| `0ea62687` How much more miles per gallon was my car getting a few months ago compared to n | multi-session | 227 | ✓ | ✓ | ✓ | answer_dc5e537d_1, answer_dc5e537d_2 | answer_dc5e537d_1, noans_dc5e537d_2, answer_dc5e537d_2, 92ee65e1, 988c6b0e |
| `10d9b85a` How many days did I spend attending workshops, lectures, and conferences in Apri | multi-session | 232 | ✓ | ✓ | ✓ | answer_e0585cb5_2, answer_e0585cb5_1 | answer_e0585cb5_2, answer_e0585cb5_1, 868d75a8, ebe3b6bf_1, d576152e_1 |
| `1192316e` What is the total time it takes I to get ready and commute to work? | multi-session | 233 | ✓ | ✓ | ✓ | answer_e184e4c3_2, answer_e184e4c3_1 | answer_e184e4c3_2, sharegpt_5HGh4Yy_0, answer_e184e4c3_1, ultrachat_243091, 6cd7234e_2 |
| `129d1232` How much money did I raise in total through all the charity events I participate | multi-session | 225 | ✓ | ✓ | ✓ | answer_1de862d6_1, answer_1de862d6_3, answer_1de862d6_2 | answer_1de862d6_3, answer_1de862d6_1, answer_1de862d6_2, noans_1de862d6_2, 0338349d_1 |
| `0e5e2d1a` I wanted to follow up on our previous conversation about binaural beats for anxi | single-session-assistant | 223 | ✗ | ✗ | ✗ | answer_ultrachat_113156 | noans_ultrachat_113156, sharegpt_rBcRfby_0, sharegpt_btv4SkQ_0, 147ab7e9_7, 7a3e3e31_1 |
| `1568498a` I'm looking back at our previous chess game and I was wondering, what was the mo | single-session-assistant | 237 | ✗ | ✗ | ✗ | answer_sharegpt_d6JJiqH_76 | f964cea3_1, 71e0db57, 28eb86ab, 38de4c2a_1, 1446e268_1 |
| `16c90bf4` I'm looking back at our previous conversation about the Seco de Cordero recipe f | single-session-assistant | 253 | ✗ | ✗ | ✗ | answer_ultrachat_294807 | 101636c0_1, cc830ab4_1, da1797c4_2, noans_ultrachat_294807, sharegpt_WZ5EF8u_0 |
| `18dcd5a5` I'm going back to our previous chat about the Lost Temple of the Djinn one-shot. | single-session-assistant | 248 | ✗ | ✗ | ✗ | answer_sharegpt_hn3IS1q_0 | sharegpt_mXYr1Gy_0, ultrachat_198366, 9844f740, ultrachat_425586, 48a72204_3 |
| `1903aded` I think we discussed work from home jobs for seniors earlier. Can you remind me  | single-session-assistant | 241 | ✗ | ✗ | ✗ | answer_sharegpt_hA7AkP3_0 | noans_sharegpt_hA7AkP3_0, sharegpt_emE20LI_0, a46d10a2_2, 9f8c432e_2, 9b4c070c |
| `1b9b7252` I wanted to follow up on our previous conversation about mindfulness techniques. | single-session-assistant | 231 | ✗ | ✗ | ✗ | answer_ultrachat_115151 | noans_ultrachat_115151, 3abaa836, d3cc5bdc_4, af4d4ecd_6, sharegpt_fUrzIST_0 |
| `1d4da289` I was thinking about our previous conversation about data privacy and security.  | single-session-assistant | 250 | ✗ | ✗ | ✗ | answer_ultrachat_348449 | 149e026c_1, 4cd929f8_1, 76e56e2c_1, sharegpt_qktLFWS_21, sharegpt_eVmxjQZ_0 |
| `1de5cff2` I was going through our previous conversation about high-end fashion brands, and | single-session-assistant | 236 | ✗ | ✗ | ✗ | answer_ultrachat_440262 | noans_ultrachat_440262, 32833e0b_1, c14dbe17, ultrachat_309360, ultrachat_187003 |
| `28bcfaac` I'm going back to our previous conversation about music theory. You mentioned so | single-session-assistant | 248 | ✗ | ✗ | ✗ | answer_ultrachat_446979 | noans_ultrachat_446979, db09198b, a27a2811, 8d410160, 989ad9e6_3 |
| `2bf43736` I was going through our previous chat and I wanted to clarify something about th | single-session-assistant | 237 | ✗ | ✗ | ✗ | answer_sharegpt_2kpncbX_13 | noans_sharegpt_2kpncbX_13, 8897a2e5, 16c3be68_1, ultrachat_57152, 445e6a7a_1 |
| `06878be2` Can you suggest some accessories that would complement my current photography se | single-session-preference | 218 | ✗ | ✗ | ✓ | answer_555dfb94 | noans_555dfb94, ultrachat_31347, ultrachat_319509, ultrachat_556731, ultrachat_506627 |
| `06f04340` What should I serve for dinner this weekend with my homegrown ingredients? | single-session-preference | 249 | ✗ | ✗ | ✗ | answer_92d5f7cd | 6e6fbb6b, sharegpt_mrZ90jA_33, cf543226_2, ultrachat_423867, 66bfa1db |
| `07b6f563` Can you suggest some useful accessories for my phone? | single-session-preference | 260 | ✗ | ✗ | ✓ | answer_d03098f9 | 0ac1a6f9_2, 6af947bf_1, 66ab6260, noans_d03098f9, ultrachat_166551 |
| `09d032c9` I've been having trouble with the battery life on my phone lately. Any tips? | single-session-preference | 239 | ✗ | ✗ | ✗ | answer_b10dce5e | d3971322_1, 16ebc8f8_4, 3fc2244f, ultrachat_501695, 87e8ec02 |
| `0a34ad58` I’m a bit anxious about getting around Tokyo. Do you have any helpful tips? | single-session-preference | 242 | ✗ | ✗ | ✗ | answer_cebb7159 | 9ca2a195_1, dd3d8e73_1, 90342357_3, 8f589040_3, ultrachat_395652 |
| `0edc2aef` Can you suggest a hotel for my upcoming trip to Miami? | single-session-preference | 236 | ✗ | ✗ | ✓ | answer_d586e9cd | 6a747f2e, noans_d586e9cd, 8464304d_2, sharegpt_AsgRx0A_0, sharegpt_pc6mFD7_39 |
| `195a1a1b` Can you suggest some activities that I can do in the evening? | single-session-preference | 257 | ✗ | ✗ | ✓ | answer_6dc4305e | ultrachat_396124, noans_6dc4305e, ultrachat_576932, ultrachat_461016, cc50c6a9 |
| `1a1907b4` I've been thinking about making a cocktail for an upcoming get-together, but I'm | single-session-preference | 264 | ✗ | ✗ | ✗ | answer_719502eb | 78dbd237, 3dced3e9_1, ultrachat_183428, 9585e0c6_1, ae77c245 |
| `1c0ddc50` Can you suggest some activities I can do during my commute to work? | single-session-preference | 270 | ✗ | ✗ | ✗ | answer_8da8c7e0 | a0aa5035, ultrachat_56046, sharegpt_fVpT6Aa_35, b33e89b5_1, af35c345 |
| `1d4e3b97` I noticed my bike seems to be performing even better during my Sunday group ride | single-session-preference | 235 | ✓ | ✓ | ✓ | answer_e6b6353d | ultrachat_50497, answer_e6b6353d, ecb24dd8_2, 0936dd0c_3, noans_e6b6353d |
| `001be529` How long did I wait for the decision on my asylum application? | single-session-user | 255 | ✓ | ✓ | ✓ | answer_530960c1 | 9becef17_3, answer_530960c1, de877349, 0f71db75_1, sharegpt_MtrF4Lm_0 |
| `0862e8bf` What is the name of my cat? | single-session-user | 243 | ✓ | ✓ | ✓ | answer_c6fd8ebd | noans_c6fd8ebd, answer_c6fd8ebd, ultrachat_102040, ultrachat_357044, a8179676 |
| `118b2229` How long is my daily commute to work? | single-session-user | 241 | ✓ | ✓ | ✓ | answer_40a90d51 | answer_40a90d51, noans_40a90d51, ultrachat_88420, 7d8b5834_1, 1f88b2b3 |
| `15745da0` How long have I been collecting vintage cameras? | single-session-user | 235 | ✓ | ✓ | ✓ | answer_586de428 | answer_586de428, 07d33eaa, noans_586de428, 768544e1, sharegpt_f28uI6i_0 |
| `19b5f2b3` How long was I in Japan for? | single-session-user | 239 | ✗ | ✗ | ✓ | answer_5ff494b9 | ultrachat_440262, cf530425_2, noans_5ff494b9, 2a99adf5_2, ultrachat_268389 |
| `1e043500` What is the name of the playlist I created on Spotify? | single-session-user | 253 | ✓ | ✓ | ✓ | answer_3e012175 | answer_3e012175, sharegpt_bph7DTk_7, ultrachat_113492, sharegpt_6QUDIXG_24, 01bd9def |
| `1faac195` Where does my sister Emily live? | single-session-user | 246 | ✓ | ✓ | ✓ | answer_d01949bf | answer_d01949bf, d2905eb6_2, sharegpt_koRE8H2_0, 48d385f0_1, 87252d80_5 |
| `21436231` How many largemouth bass did I catch on my fishing trip to Lake Michigan? | single-session-user | 254 | ✓ | ✓ | ✓ | answer_1e6d4567 | noans_1e6d4567, answer_1e6d4567, b307196d, ultrachat_236469, ultrachat_115100 |
| `25e5aa4f` Where did I complete my Bachelor's degree in Computer Science? | single-session-user | 252 | ✗ | ✗ | ✗ | answer_986de8c3 | 1de862d6_2, noans_986de8c3, d22ef93f, 48f804a3, ultrachat_373294 |
| `29f2956b` How much time do I dedicate to practicing guitar every day? | single-session-user | 247 | ✓ | ✓ | ✓ | answer_7cc5362f | answer_7cc5362f, noans_7cc5362f, 90f7041a_3, 88361fdd, sharegpt_jZOf9E5_0 |
| `08f4fc43` How many days had passed between the Sunday mass at St. Mary's Church and the As | temporal-reasoning | 239 | ✗ | ✓ | ✗ | answer_6ea1541e_2, answer_6ea1541e_1 | answer_6ea1541e_1, sharegpt_iR0IT8N_0, sharegpt_8HDT3fb_0, ultrachat_444535, ultrachat_359609 |
| `0bb5a684` How many days before the team meeting I was preparing for did I attend the works | temporal-reasoning | 228 | ✓ | ✓ | ✓ | answer_e936197f_1, answer_e936197f_2 | answer_e936197f_1, noans_e936197f_1, answer_e936197f_2, 826d51da_3, d794dec9_2 |
| `0bc8ad92` How many months have passed since I last visited a museum with a friend? | temporal-reasoning | 218 | ✗ | ✗ | ✗ | answer_f4ea84fb_3, answer_f4ea84fb_2, answer_f4ea84fb_1 | noans_f4ea84fb_3, ultrachat_465468, ultrachat_349938, sharegpt_9oSrWUg_5, a268827b_2 |
| `0bc8ad93` I mentioned visiting a museum two months ago. Did I visit with a friend or not? | temporal-reasoning | 240 | ✓ | ✓ | ✓ | answer_f4ea84fc_3, answer_f4ea84fc_2, answer_f4ea84fc_1 | noans_f4ea84fc_3, 2c185a2b_1, 7285299a_2, answer_f4ea84fc_2, noans_f4ea84fc_1 |
| `0db4c65d` How many days had passed since I finished reading 'The Seven Husbands of Evelyn  | temporal-reasoning | 229 | ✗ | ✓ | ✓ | answer_b9e32ff8_1, answer_b9e32ff8_2 | answer_b9e32ff8_2, noans_b9e32ff8_2, noans_b9e32ff8_1, sharegpt_5NoXULS_0, sharegpt_S0mG9La_54 |
| `2a1811e2` How many days had passed between the Hindu festival of Holi and the Sunday mass  | temporal-reasoning | 237 | ✗ | ✓ | ✗ | answer_1cc3cd0c_1, answer_1cc3cd0c_2 | answer_1cc3cd0c_2, noans_1cc3cd0c_2, 3fd1a1e8_1, sharegpt_QIzKKwQ_0, b94ad1bc_4 |
| `2c63a862` How many days did it take for me to find a house I loved after starting to work  | temporal-reasoning | 262 | ✗ | ✗ | ✗ | answer_d39b7977_1, answer_d39b7977_2 | 33baaaab_1, noans_d39b7977_2, noans_d39b7977_1, ultrachat_189628, 64eea322_1 |
| `2ebe6c90` How many days did it take me to finish 'The Nightingale' by Kristin Hannah? | temporal-reasoning | 240 | ✓ | ✓ | ✓ | answer_c9d35c00_1, answer_c9d35c00_2 | answer_c9d35c00_2, answer_c9d35c00_1, noans_c9d35c00_1, ultrachat_243955, 1850bfb1 |
| `2ebe6c92` Which book did I finish a week ago? | temporal-reasoning | 242 | ✗ | ✗ | ✗ | answer_c9d35c00_1, answer_c9d35c00_2 | noans_c9d35c00_2, fb303dd2_2, 1ba79ea8_1, 9d4312f6_3, sharegpt_KznkJ2p_6 |
| `370a8ff4` How many weeks had passed since I recovered from the flu when I went on my 10th  | temporal-reasoning | 245 | ✗ | ✓ | ✗ | answer_61d1be50_1, answer_61d1be50_2 | noans_61d1be50_1, 2b4eaee0_1, answer_61d1be50_2, 21a51dee_2, cfde748a |
