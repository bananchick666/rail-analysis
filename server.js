const express = require('express');
const XLSX = require('xlsx');
const ss = require('simple-statistics');
const path = require('path');

const app = express();
const port = 3000;

app.use(express.static('public'));
app.use(express.json());

function loadData() {
    try {
        const workbook = XLSX.readFile('baza.xlsx');
        const sheetName = 'исходные данные';
        const worksheet = workbook.Sheets[sheetName];
        const data = XLSX.utils.sheet_to_json(worksheet, { header: 1 });
        
        const rows = data.slice(1).map((row, index) => ({
            '№': row[0],
            'Параметр': row[1],
            'Длина_м': row[2],
            'Величина_мм': row[3],
            'Период_мес': row[4],
            'Количество_появлений_шт': row[5]
        }));
        
        return rows;
    } catch (error) {
        console.error('Ошибка загрузки Excel:', error);
        return [];
    }
}

function classifyWidth(value) {
    if (value <= 0) return 'invalid';
    if (value === 1520) return 'norm';
    if (value >= 1 && value <= 1513) return 'degree_3_5';
    if (value >= 1514 && value <= 1519) return 'degree_1_2';
    if (value > 1520) return 'expansion';
    return 'other';
}

function regressionAnalysis(data) {
    if (!data || data.length < 2) {
        return null;
    }
    
    try {
        const points = data.map(d => [d['Период_мес'], d['Величина_мм']]);
        
        const regression = ss.linearRegression(points);
        const line = ss.linearRegressionLine(regression);
        
        const X = data.map(d => d['Период_мес']);
        const y = data.map(d => d['Величина_мм']);
        const yPred = X.map(x => line(x));
        
        const rSquared = ss.rSquared(points, line);
        const r = Math.sqrt(rSquared) * (regression.m >= 0 ? 1 : -1);
        
        const Xmean = ss.mean(X);
        const Ymean = ss.mean(y);
        const slope = regression.m;
        const intercept = regression.b;
        
        const simpleEquation = `Y = ${slope.toFixed(4)}·X ${intercept >= 0 ? '+' : '-'} ${Math.abs(intercept).toFixed(4)}`;
        const fullEquation = `Y - ${Ymean.toFixed(2)} = ${slope.toFixed(4)}·(X - ${Xmean.toFixed(2)})`;
        
        const ciLower = yPred.map(val => val - 10);
        const ciUpper = yPred.map(val => val + 10);
        
        const outliers = [];
        X.forEach((x, i) => {
            if (y[i] < ciLower[i] || y[i] > ciUpper[i]) {
                outliers.push({
                    x: x,
                    y: y[i],
                    predicted: yPred[i],
                    difference: y[i] - yPred[i]
                });
            }
        });
        
        return {
            X, y, yPred, ciLower, ciUpper,
            slope, intercept,
            simpleEquation,
            fullEquation,
            r2: rSquared,
            r: r,
            Xmean, Ymean,
            outliers: outliers,
            pointCount: X.length
        };
    } catch (error) {
        console.error('Ошибка регрессионного анализа:', error);
        return null;
    }
}

app.get('/api/data', (req, res) => {
    try {
        const allData = loadData();
        const widthData = allData.filter(row => row['Параметр'] === 'Ширина рельсовой колеи');
        
        widthData.forEach(row => {
            row['Класс'] = classifyWidth(row['Величина_мм']);
        });
        
        console.log('\n=== СТАТИСТИКА ===');
        console.log('Всего записей:', widthData.length);
        
        const mainTable = widthData.filter(row => row['Класс'] === 'degree_3_5');
        const deg12Table = widthData.filter(row => row['Класс'] === 'degree_1_2');
        const normTable = widthData.filter(row => row['Класс'] === 'norm');
        const invalidTable = widthData.filter(row => row['Класс'] === 'invalid');
        
        console.log('3-5 степень:', mainTable.length);
        console.log('1-2 степень:', deg12Table.length);
        console.log('Норма:', normTable.length);
        console.log('Некорректные:', invalidTable.length);
        
        const singleData = mainTable.filter(row => row['Количество_появлений_шт'] === 1);
        const multipleData = mainTable.filter(row => row['Количество_появлений_шт'] > 1);
        
        console.log('Одиночные:', singleData.length);
        console.log('Множественные:', multipleData.length);
        
        const singleReg = regressionAnalysis(singleData);
        const multipleReg = regressionAnalysis(multipleData);
        
        const stats = {
            total_records: widthData.length,
            degree_3_5: mainTable.length,
            degree_1_2: deg12Table.length,
            norm: normTable.length,
            invalid: invalidTable.length
        };
        
        res.json({
            main_table: mainTable,
            deg12_table: deg12Table,
            norm_table: normTable,
            invalid_table: invalidTable,
            single_regression: singleReg,
            multiple_regression: multipleReg,
            stats: stats
        });
    } catch (error) {
        console.error('Ошибка API:', error);
        res.status(500).json({ error: error.message });
    }
});

app.listen(port, () => {
    console.log(`Сервер запущен: http://localhost:${port}`);
}).on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
        console.log(`Порт ${port} занят. Попробуйте:`);
        console.log(`1. Закрыть другие приложения`);
        console.log(`2. Или выполнить: npx kill-port ${port}`);
    }
});