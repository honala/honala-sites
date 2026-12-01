(() => {
  const svgNamespace = 'http://www.w3.org/2000/svg';
  const charts = new WeakMap();
  const platforms = [
    { key: 'amazon', name: 'Amazon', color: '#6a4dfa' },
    { key: 'ozon', name: 'Ozon', color: '#05a9c6' },
  ];
  const currency = new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency: 'CNY',
    currencyDisplay: 'narrowSymbol',
    maximumFractionDigits: 0,
  });
  const count = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 0 });
  let chartId = 0;

  function svgNode(name, attributes = {}, label) {
    const node = document.createElementNS(svgNamespace, name);
    Object.entries(attributes).forEach(([key, value]) => node.setAttribute(key, value));
    if (label !== undefined) node.textContent = label;
    return node;
  }

  function yAxisStep(maximum) {
    const interval = Math.max(1, maximum / 4);
    const place = 10 ** Math.floor(Math.log10(interval));
    return [1, 2, 2.5, 5, 10].find((factor) => factor * place >= interval) * place;
  }

  function axisText(value, metric) {
    const abbreviated = value >= 1000 ? (value / 1000) + 'k' : count.format(value);
    return metric === 'sales' ? '¥' + abbreviated : abbreviated;
  }

  function seriesPath(points) {
    if (!points.length) return '';
    const path = ['M ' + points[0].join(' ')];
    const slopes = points.slice(1).map(([x, y], index) => {
      const [previousX, previousY] = points[index];
      return (y - previousY) / (x - previousX);
    });
    const tangents = points.map((_, index) => {
      if (index === 0) return slopes[0];
      if (index === points.length - 1) return slopes[index - 1];
      const before = slopes[index - 1];
      const after = slopes[index];
      return before * after > 0 ? (2 * before * after) / (before + after) : 0;
    });

    points.slice(1).forEach(([x, y], index) => {
      const [previousX, previousY] = points[index];
      const offset = (x - previousX) / 3;
      path.push([
        'C', previousX + offset, previousY + offset * tangents[index],
        x - offset, y - offset * tangents[index + 1], x, y,
      ].join(' '));
    });
    return path.join(' ');
  }

  function chartLabels(total, width, recent) {
    const target = Math.min(total, width < 440 ? 5 : Number(recent) === 30 ? 6 : 7);
    if (target <= 1) return [0];
    return Array.from({ length: target }, (_, index) => (
      Math.round(index * (total - 1) / (target - 1))
    ));
  }

  function addChartStyles() {
    if (document.getElementById('erp-chart-styles')) return;
    const style = document.createElement('style');
    style.id = 'erp-chart-styles';
    style.textContent = `
      .erp-chart { position: relative; height: var(--erp-chart-height, 235px); min-width: 0; width: 100%; }
      .erp-chart__svg { width: 100%; height: 100%; display: block; overflow: visible; }
      .erp-chart__axis { fill: #737487; font-family: inherit; font-size: 12px; font-weight: 500; }
      .erp-chart__tip {
        position: absolute; z-index: 2; min-width: 120px; padding: 9px 11px;
        border: 1px solid #eae8f4; border-radius: 10px; background: #fff;
        color: #424158; box-shadow: 0 5px 16px #37306312; pointer-events: none;
        font-size: 12px; font-weight: 550; line-height: 1.5; white-space: nowrap;
      }
      .erp-chart__date { color: #737487; margin-bottom: 4px; }
      .erp-chart__value { display: flex; align-items: center; gap: 6px; }
      .erp-chart__value strong { margin-left: auto; padding-left: 8px; font-weight: 700; color: #211d35; font-variant-numeric: tabular-nums; }
      .erp-chart__dot { display: inline-block; flex: 0 0 6px; height: 6px; border-radius: 50%; }
      .erp-chart__interaction { position: absolute; z-index: 1; cursor: crosshair; touch-action: pan-y; border-radius: 4px; }
      .erp-chart__interaction:focus-visible { outline: 2px solid #6a4dfa; outline-offset: 3px; }
      .erp-chart__curve { animation: erp-chart-appear .38s ease both; }
      @keyframes erp-chart-appear { from { opacity: 0; } to { opacity: 1; } }
      @media (prefers-reduced-motion: reduce) { .erp-chart__curve { animation: none; } }
    `;
    document.head.append(style);
  }

  function renderChart(chart) {
    const { element, options, selectedLabel, id } = chart;
    const { amazon = [], ozon = [], labels = [], recent = '7', hidden = [], metric = 'sales' } = options;
    const series = platforms
      .map((platform) => ({ ...platform, values: platform.key === 'amazon' ? amazon : ozon }))
      .filter(({ key, values }) => !hidden.includes(key) && values.length > 0);
    const length = Math.min(labels.length, Math.max(amazon.length, ozon.length));
    const width = Math.max(220, Math.round(element.clientWidth || 660));
    const height = element.clientHeight || 235;
    const xStart = width < 400 ? 40 : 47;
    const xEnd = width - 12;
    const yStart = 13;
    const yEnd = height - 32;
    const maximum = Math.max(1, ...series.flatMap(({ values }) => values));
    const step = yAxisStep(maximum);
    const plotX = (index) => length < 2 ? (xStart + xEnd) / 2 : xStart + (xEnd - xStart) * index / (length - 1);
    const plotY = (value) => yEnd - (yEnd - yStart) * (value / (step * 4));
    const svg = svgNode('svg', { class: 'erp-chart__svg', viewBox: '0 0 ' + width + ' ' + height, 'aria-hidden': 'true' });
    const defs = svgNode('defs');
    svg.append(defs);

    for (let index = 0; index <= 4; index += 1) {
      const value = step * index;
      const y = plotY(value);
      svg.append(
        svgNode('line', {
          x1: xStart, x2: xEnd, y1: y, y2: y, stroke: '#e9e8f1',
          'stroke-dasharray': index === 0 ? '0' : '4 5',
        }),
        svgNode('text', { class: 'erp-chart__axis', x: xStart - 10, y: y + 4, 'text-anchor': 'end' }, axisText(value, metric)),
      );
    }

    if (length > 0) {
      chartLabels(length, width, recent).forEach((index) => {
        svg.append(svgNode('text', {
          class: 'erp-chart__axis',
          x: plotX(index),
          y: yEnd + 23,
          'text-anchor': index === 0 && length > 1 ? 'start' : index === length - 1 && length > 1 ? 'end' : 'middle',
        }, labels[index]));
      });
    }

    const curves = svgNode('g', { class: 'erp-chart__curve' });
    const areas = svgNode('g');
    const strokes = svgNode('g');
    curves.append(areas, strokes);
    series.forEach(({ key, values, color }) => {
      const points = values.slice(0, length).map((value, index) => [plotX(index), plotY(value)]);
      if (!points.length) return;
      const path = seriesPath(points);
      const gradient = svgNode('linearGradient', { id: id + '-' + key, x1: 0, x2: 0, y1: 0, y2: 1 });
      gradient.append(
        svgNode('stop', { offset: '0%', 'stop-color': color, 'stop-opacity': key === 'amazon' ? '.17' : '.10' }),
        svgNode('stop', { offset: '100%', 'stop-color': color, 'stop-opacity': '.015' }),
      );
      defs.append(gradient);
      areas.append(svgNode('path', {
        d: path + ' L ' + points.at(-1)[0] + ' ' + yEnd + ' L ' + points[0][0] + ' ' + yEnd + ' Z',
        fill: 'url(#' + id + '-' + key + ')',
      }));
      strokes.append(svgNode('path', {
        d: path, fill: 'none', stroke: color, 'stroke-width': '2.6', 'stroke-linecap': 'round', 'stroke-linejoin': 'round',
      }));
    });
    svg.append(curves);
    element.replaceChildren(svg);

    if (!series.length || !length) {
      svg.append(svgNode('text', {
        class: 'erp-chart__axis', x: (xStart + xEnd) / 2, y: (yStart + yEnd) / 2, 'text-anchor': 'middle',
      }, '暂无可显示的数据'));
      return;
    }

    const selection = svgNode('g');
    svg.append(selection);

    const tip = document.createElement('div');
    tip.className = 'erp-chart__tip';
    tip.setAttribute('aria-hidden', 'true');

    const interaction = document.createElement('div');
    interaction.className = 'erp-chart__interaction';
    interaction.tabIndex = 0;
    interaction.setAttribute('role', 'slider');
    interaction.setAttribute('aria-label', metric === 'sales' ? '按日期查看销售额' : '按日期查看订单量');
    interaction.setAttribute('aria-valuemin', '1');
    interaction.setAttribute('aria-valuemax', String(length));
    Object.assign(interaction.style, {
      top: yStart + 'px',
      left: xStart + 'px',
      width: xEnd - xStart + 'px',
      height: yEnd - yStart + 'px',
    });
    element.append(interaction, tip);

    function select(index) {
      const current = Math.min(length - 1, Math.max(0, index));
      const x = plotX(current);
      const displayed = series.filter(({ values }) => values[current] !== undefined);
      const primaryY = plotY(displayed[0]?.values[current] ?? 0);
      const valueText = (value) => metric === 'sales' ? currency.format(value) : count.format(value) + ' 单';
      chart.selectedLabel = labels[current];
      chart.selectedIndex = current;

      selection.replaceChildren(svgNode('line', {
        x1: x, x2: x, y1: yStart, y2: yEnd, stroke: '#a59bc8', 'stroke-dasharray': '3 4',
      }));
      displayed.forEach(({ values, color }, position) => {
        const y = plotY(values[current]);
        if (position === 0) selection.append(svgNode('circle', { cx: x, cy: y, r: 9, fill: color, opacity: '.13' }));
        selection.append(svgNode('circle', {
          cx: x, cy: y, r: position === 0 ? 4.7 : 4, fill: '#fff', stroke: color, 'stroke-width': '2.3',
        }));
      });

      const date = document.createElement('div');
      date.className = 'erp-chart__date';
      date.textContent = labels[current];
      tip.replaceChildren(date);
      displayed.forEach(({ name, values, color }) => {
        const row = document.createElement('div');
        row.className = 'erp-chart__value';
        const dot = document.createElement('span');
        dot.className = 'erp-chart__dot';
        dot.style.background = color;
        const value = document.createElement('strong');
        value.textContent = valueText(values[current]);
        row.append(dot, name, value);
        tip.append(row);
      });
      const tipWidth = tip.offsetWidth;
      const left = x + tipWidth + 16 < xEnd ? x + 14 : Math.max(xStart, x - tipWidth - 14);
      tip.style.left = left + 'px';
      tip.style.top = Math.max(yStart + 3, Math.min(primaryY - 27, yEnd - tip.offsetHeight - 3)) + 'px';
      interaction.setAttribute('aria-valuenow', String(current + 1));
      interaction.setAttribute('aria-valuetext', [
        labels[current],
        ...displayed.map(({ name, values }) => name + ' ' + valueText(values[current])),
      ].join('，'));
    }

    interaction.addEventListener('pointermove', (event) => {
      const bounds = interaction.getBoundingClientRect();
      const index = Math.round((event.clientX - bounds.left) / bounds.width * (length - 1));
      if (index !== chart.selectedIndex) select(index);
    });
    interaction.addEventListener('pointerdown', (event) => {
      const bounds = interaction.getBoundingClientRect();
      select(Math.round((event.clientX - bounds.left) / bounds.width * (length - 1)));
    });
    interaction.addEventListener('keydown', (event) => {
      const keyTargets = {
        ArrowLeft: chart.selectedIndex - 1,
        ArrowDown: chart.selectedIndex - 1,
        ArrowRight: chart.selectedIndex + 1,
        ArrowUp: chart.selectedIndex + 1,
        Home: 0,
        End: length - 1,
      };
      if (!Object.hasOwn(keyTargets, event.key)) return;
      event.preventDefault();
      select(keyTargets[event.key]);
    });

    const retainedIndex = labels.indexOf(selectedLabel);
    select(retainedIndex >= 0 ? retainedIndex : Math.max(0, length - 2));
  }

  window.drawSalesChart = (options) => {
    const mount = document.getElementById('chartCanvas');
    if (!mount) return;
    addChartStyles();
    let chart = charts.get(mount);
    if (!chart) {
      const element = document.createElement('div');
      element.className = 'erp-chart';
      element.setAttribute('role', 'group');
      mount.replaceChildren(element);
      chart = { element, id: 'erp-sales-chart-' + ++chartId, options };
      charts.set(mount, chart);
      if ('ResizeObserver' in window) {
        const observer = new ResizeObserver(([entry]) => {
          const width = Math.round(entry.contentRect.width);
          const height = Math.round(entry.contentRect.height);
          if (width > 0 && height > 0 && (width !== chart.width || height !== chart.height)) {
            chart.width = width;
            chart.height = height;
            renderChart(chart);
          }
        });
        observer.observe(element);
      }
    }
    chart.element.setAttribute('aria-label', options.metric === 'orders' ? '订单趋势' : '销售趋势');
    if (chart.options.recent !== options.recent) chart.selectedLabel = undefined;
    chart.options = options;
    chart.width = chart.element.clientWidth;
    chart.height = chart.element.clientHeight;
    renderChart(chart);
  };
})();
