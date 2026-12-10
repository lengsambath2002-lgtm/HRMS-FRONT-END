FROM node:18-alpine

WORKDIR /app

COPY package*.json ./

RUN npm -f install

COPY . .

RUN npm run build

EXPOSE 3400

CMD ["npm", "start"]