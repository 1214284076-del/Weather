const refreshButton = document.querySelector("#refresh-button");
const manualForm = document.querySelector("#manual-form");
const cityInput = document.querySelector("#city-input");
const cityButton = document.querySelector("#city-button");
const message = document.querySelector("#message");
const dashboard = document.querySelector("#dashboard");
const forecastList = document.querySelector("#forecast-list");

const fields = {
  locationName: document.querySelector("#location-name"),
  weatherText: document.querySelector("#weather-text"),
  temperature: document.querySelector("#temperature"),
  adviceText: document.querySelector("#advice-text"),
  apparentTemperature: document.querySelector("#apparent-temperature"),
  humidity: document.querySelector("#humidity"),
  windSpeed: document.querySelector("#wind-speed"),
  rainProbability: document.querySelector("#rain-probability"),
  updatedAt: document.querySelector("#updated-at"),
};

const weatherEndpoint = "https://api.open-meteo.com/v1/forecast";
const geocodingEndpoint = "https://geocoding-api.open-meteo.com/v1/search";

const weatherNames = {
  0: "晴朗",
  1: "大致晴朗",
  2: "局部多云",
  3: "阴天",
  45: "有雾",
  48: "雾凇",
  51: "小毛毛雨",
  53: "中等毛毛雨",
  55: "较强毛毛雨",
  61: "小雨",
  63: "中雨",
  65: "大雨",
  71: "小雪",
  73: "中雪",
  75: "大雪",
  80: "阵雨",
  81: "较强阵雨",
  82: "强阵雨",
  95: "雷雨",
  96: "雷雨伴小冰雹",
  99: "雷雨伴大冰雹",
};

window.addEventListener("load", loadByLocation);
refreshButton.addEventListener("click", loadByLocation);

manualForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  const city = cityInput.value.trim();
  if (!city) {
    showMessage("请输入城市名字。");
    return;
  }

  setLoading(true);
  showMessage("正在查询这个城市的天气...");

  try {
    const place = await findCity(city);
    const weather = await fetchWeather(place.latitude, place.longitude);
    renderWeather(weather, buildLocationName(place));
    showMessage("");
  } catch (error) {
    hideDashboard(error.message || "查询失败，请稍后再试。");
  } finally {
    setLoading(false);
  }
});

function loadByLocation() {
  if (!navigator.geolocation) {
    hideDashboard("当前浏览器不支持定位，请手动输入城市。");
    return;
  }

  setLoading(true);
  showMessage("正在获取当前位置...");

  navigator.geolocation.getCurrentPosition(
    async (position) => {
      try {
        showMessage("正在读取附近天气...");
        const { latitude, longitude } = position.coords;
        const weather = await fetchWeather(latitude, longitude);
        renderWeather(weather, "当前位置");
        showMessage("");
      } catch (error) {
        hideDashboard(error.message || "天气数据暂时不可用。");
      } finally {
        setLoading(false);
      }
    },
    () => {
      setLoading(false);
      hideDashboard("定位被拒绝或不可用，请手动输入城市查询。");
    },
    {
      enableHighAccuracy: false,
      timeout: 10000,
      maximumAge: 600000,
    },
  );
}

async function findCity(city) {
  const params = new URLSearchParams({
    name: city,
    count: "1",
    language: "zh",
    format: "json",
  });

  const response = await fetch(`${geocodingEndpoint}?${params}`);
  if (!response.ok) {
    throw new Error("城市搜索服务暂时不可用。");
  }

  const data = await response.json();
  if (!data.results?.length) {
    throw new Error("没有找到这个城市，请换个名字试试。");
  }

  return data.results[0];
}

async function fetchWeather(latitude, longitude) {
  const params = new URLSearchParams({
    latitude,
    longitude,
    current:
      "temperature_2m,apparent_temperature,relative_humidity_2m,weather_code,wind_speed_10m",
    daily:
      "weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max",
    timezone: "auto",
    forecast_days: "5",
    temperature_unit: "celsius",
    wind_speed_unit: "kmh",
  });

  const response = await fetch(`${weatherEndpoint}?${params}`);
  if (!response.ok) {
    throw new Error("天气数据暂时不可用。");
  }

  const data = await response.json();
  if (!data.current || !data.daily) {
    throw new Error("这里暂时没有可用天气数据。");
  }

  return data;
}

function renderWeather(weather, locationName) {
  const current = weather.current;
  const todayRain = weather.daily.precipitation_probability_max?.[0] ?? 0;
  const todayMax = weather.daily.temperature_2m_max?.[0];
  const todayMin = weather.daily.temperature_2m_min?.[0];
  const weatherName = weatherNames[current.weather_code] || "天气状况未知";

  fields.locationName.textContent = locationName;
  fields.weatherText.textContent = weatherName;
  fields.temperature.textContent = Math.round(current.temperature_2m);
  fields.apparentTemperature.textContent = `${Math.round(current.apparent_temperature)} °C`;
  fields.humidity.textContent = `${Math.round(current.relative_humidity_2m)}%`;
  fields.windSpeed.textContent = `${Math.round(current.wind_speed_10m)} km/h`;
  fields.rainProbability.textContent = `${Math.round(todayRain)}%`;
  fields.updatedAt.textContent = `更新于 ${formatTime(current.time)}`;
  fields.adviceText.textContent = buildAdvice({
    apparentTemperature: current.apparent_temperature,
    windSpeed: current.wind_speed_10m,
    rainProbability: todayRain,
    weatherCode: current.weather_code,
    maxTemperature: todayMax,
    minTemperature: todayMin,
  });

  renderForecast(weather.daily);
  dashboard.classList.remove("is-hidden");
}

function renderForecast(daily) {
  forecastList.innerHTML = daily.time
    .map((date, index) => {
      const code = daily.weather_code[index];
      const max = Math.round(daily.temperature_2m_max[index]);
      const min = Math.round(daily.temperature_2m_min[index]);
      const rain = Math.round(daily.precipitation_probability_max[index] ?? 0);

      return `
        <article class="forecast-card">
          <span class="forecast-day">${formatDay(date, index)}</span>
          <p class="forecast-weather">${weatherNames[code] || "天气待更新"}</p>
          <p class="forecast-temp">${min}° / ${max}°</p>
          <span>降雨 ${rain}%</span>
        </article>
      `;
    })
    .join("");
}

function buildAdvice(weather) {
  const parts = [];
  const feels = weather.apparentTemperature;
  const dayRange =
    Number.isFinite(weather.maxTemperature) && Number.isFinite(weather.minTemperature)
      ? `今天大约 ${Math.round(weather.minTemperature)}° 到 ${Math.round(weather.maxTemperature)}°。`
      : "";

  if (feels >= 30) {
    parts.push("体感偏热，建议短袖、薄裤或透气裙装，注意补水和防晒。");
  } else if (feels >= 24) {
    parts.push("体感温暖，短袖或薄衬衫比较合适，早晚可备一件轻薄外套。");
  } else if (feels >= 18) {
    parts.push("体感舒适偏凉，建议长袖、薄外套或卫衣。");
  } else if (feels >= 10) {
    parts.push("体感较凉，建议外套、针织衫或薄毛衣。");
  } else {
    parts.push("体感寒冷，建议厚外套、围巾，通勤时间注意保暖。");
  }

  if (weather.rainProbability >= 55 || [51, 53, 55, 61, 63, 65, 80, 81, 82, 95].includes(weather.weatherCode)) {
    parts.push("降雨概率较高，出门带伞，鞋子尽量选防滑耐水的。");
  } else if (weather.rainProbability >= 30) {
    parts.push("可能有零星降雨，包里放一把折叠伞会安心。");
  }

  if (weather.windSpeed >= 28) {
    parts.push("风比较大，外套选择抗风一点的款式。");
  }

  return `${dayRange}${parts.join("")}`;
}

function buildLocationName(place) {
  return [place.name, place.admin1, place.country].filter(Boolean).join("，");
}

function formatTime(value) {
  return new Intl.DateTimeFormat("zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(value));
}

function formatDay(value, index) {
  if (index === 0) {
    return "今天";
  }

  return new Intl.DateTimeFormat("zh-CN", {
    weekday: "short",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

function setLoading(isLoading) {
  refreshButton.disabled = isLoading;
  cityButton.disabled = isLoading;
  refreshButton.textContent = isLoading ? "定位中" : "重新定位";
  cityButton.textContent = isLoading ? "查询中" : "查询城市";
}

function showMessage(text) {
  message.textContent = text;
}

function hideDashboard(text) {
  dashboard.classList.add("is-hidden");
  showMessage(text);
}
