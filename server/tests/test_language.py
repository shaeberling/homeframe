import re
from pathlib import Path

import httpx
import pytest
from fastapi.testclient import TestClient

from homeframe.app import create_app
from homeframe.config import LANGUAGES, Config, ConfigError, Instance, load_config, share
from homeframe.dashboard import _battery_detail, _sensor_attention, shown_error
from homeframe.demo import demo_config
from homeframe.ha import describe_error
from homeframe.people import _from_home

PAGE = Path(__file__).resolve().parent.parent / "web" / "dashboard"
CONFIG = """
instances:
  - id: home
    name: Home
    url: https://ha.example.com
    token: secret
"""


def test_the_language_is_english_unless_the_config_says_otherwise(tmp_path):
    path = tmp_path / "config.yaml"
    path.write_text(CONFIG)
    assert load_config(path).language == "en"
    path.write_text(CONFIG + "language: DE\n")
    assert load_config(path).language == "de"
    path.write_text(CONFIG + "language: fr\n")
    with pytest.raises(ConfigError, match="language"):
        load_config(path)


@pytest.mark.parametrize("shared", [False, True])
def test_the_page_says_its_language_before_anything_else(shared):
    config = demo_config()
    config.language = "de"
    with TestClient(create_app(share(config) if shared else config, 8080)) as client:
        for path in ("/", "/index.html"):
            page = client.get(path)
            assert page.status_code == 200 and '<html lang="de">' in page.text, path
            assert page.headers["cache-control"] == "no-cache"


def table(name: str) -> dict[str, str]:
    """A table of web/dashboard/i18n.js, as {English: translation}."""
    source = (PAGE / "i18n.js").read_text()
    body = re.search(rf"const {name} = \{{\n(.*?)\n\}};", source, re.S).group(1)
    return dict(re.findall(r"^\s*'((?:[^'\\]|\\.)*)': '((?:[^'\\]|\\.)*)',", body, re.M))


def test_every_text_of_the_page_has_a_german_translation():
    german = table("GERMAN")
    script = (PAGE / "app.js").read_text()
    texts = set(re.findall(r"\bt\('((?:[^'\\]|\\.)*)'", script))
    page = (PAGE / "index.html").read_text()
    for tag, attrs, inner in re.findall(r"<(\w+)([^>]*\bdata-t\b[^>]*)>([^<]*)<", page):
        wanted = re.search(r'data-t(?:="([^"]*)")?', attrs).group(1) or "text"
        for what in wanted.split():
            texts.add(inner if what == "text" else re.search(rf'{what}="([^"]*)"', attrs).group(1))
    assert len(texts) > 150
    assert sorted(texts - german.keys()) == []


def matches(templates, text: str) -> bool:
    pattern = lambda template: "^" + "".join(  # noqa: E731
        "(.+?)" if re.fullmatch(r"\{\w+\}", part) else re.escape(part) for part in re.split(r"(\{\w+\})", template)
    ) + "$"
    return any(re.match(pattern(template), text, re.S) for template in templates)


def test_what_the_server_writes_has_a_german_translation():
    templates = table("GERMAN_FROM_SERVER").keys()
    instance = Instance(id="home", name="Home", url="https://ha.example.com", token="secret")
    request = httpx.Request("GET", "https://ha.example.com/api/states")
    errors = [
        httpx.ConnectError("All connection attempts failed"),
        httpx.ConnectError(""),
        httpx.ConnectError("[SSL: WRONG_VERSION_NUMBER] wrong version number"),
        httpx.ConnectError("[SSL: CERTIFICATE_VERIFY_FAILED] certificate verify failed"),
        httpx.ReadTimeout("timed out"),
        httpx.HTTPStatusError("denied", request=request, response=httpx.Response(401, request=request)),
        httpx.HTTPStatusError("broken", request=request, response=httpx.Response(500, request=request)),
        TimeoutError(),
    ]
    states = {"zone.home": {"attributes": {"latitude": 52.52, "longitude": 13.40}}}
    shared = share(Config(instances=[instance]))
    attention = []
    for status in ("offline", "critical", "low"):
        view = {"status": status, "name": "Bath", "key": "home:sensor.bath", "entity": "sensor.bath", "note": None,
                "since": None, "value": 6.12, "unit": "°C", "low": 16, "critical": 8}
        _sensor_attention(instance, view, lambda *_args, **item: attention.append(item["detail"]))
    texts = [
        *attention,
        *(describe_error(error, instance) for error in errors),
        shown_error(shared, "Cannot connect"),
        _battery_detail("binary_sensor.door_battery_low", "on", shared.attention),
        _battery_detail("sensor.door_battery", "12.5", shared.attention),
        _from_home(states, 52.53, 13.41),
        _from_home(states, 53.55, 9.99),
        "Temperatures", "Offline", "Entity not found in Home Assistant", "Home", "Away", "Unknown",
    ]
    assert [text for text in texts if not matches(templates, text)] == []


def test_every_language_of_the_config_has_its_table():
    source = (PAGE / "i18n.js").read_text()
    for code in LANGUAGES[1:]:
        assert re.search(rf"\b{code}: \[", source), code
