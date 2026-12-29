#!/usr/bin/env python3
"""重新生成 names.json（英雄、装备和海克斯的中文名）。游戏出新版本、网页上冒出「未知」时跑一次：python3 tools/names.py

为什么不让网页直接读原表：腾讯的装备表压缩后还有 120 KB，海克斯表在国外的站上，国内不一定打得开。
"""
import json
import pathlib
import urllib.request


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": "names-script/1.0"})      # 不写会被海克斯那个站拒绝（403）
    with urllib.request.urlopen(req, timeout=30) as r:
        return json.load(r)


items = get("https://game.gtimg.cn/images/lol/act/img/js/items/items.js")["items"]
DATA = "https://raw.communitydragon.org/latest/plugins/rcp-be-lol-game-data/global/zh_cn/v1/"
augments = get(DATA + "cherry-augments.json")
# 只要成装：不能再合成、卖价够高，去掉鞋子和消耗品。散件的「得分」没有意义
big = {i["itemId"]: i["name"] for i in items
       if not i["into"] and int(i["total"] or 0) >= 2000 and not {"Boots", "Consumable", "Trinket"} & set(i["types"])}
# 腾讯的表里没有会进化的装备（魔切、炽天使之拥、末日寒冬），从另一份补
known = {i["itemId"] for i in items}
big |= {str(i["id"]): i["name"] for i in get(DATA + "items.json")
        if str(i["id"]) not in known and i["name"] and not i["to"] and i["priceTotal"] >= 2000 and not {"Boots", "Consumable", "Trinket"} & set(i["categories"])}
tier = {"kSilver": 0, "kGold": 1, "kPrismatic": 2}
heroes = get("https://game.gtimg.cn/images/lol/act/img/js/heroList/hero_list.js")["hero"]
names = {
    "items": big,
    "heroes": [{k: h[k] for k in ("heroId", "title", "alias", "roles")} for h in heroes],
    "augments": {a["id"]: [a["nameTRA"], tier.get(a["rarity"], 0), a["augmentLargeIconPath"].lower().removeprefix("/lol-game-data/assets/")] for a in augments if a["nameTRA"]},
}
pathlib.Path(__file__).parent.parent.joinpath("names.json").write_text(json.dumps(names, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
print(len(names["items"]), "件装备，", len(names["augments"]), "个海克斯")
