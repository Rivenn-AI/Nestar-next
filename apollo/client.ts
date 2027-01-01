import { useMemo } from 'react';
import { ApolloClient, ApolloLink, InMemoryCache, split, from, NormalizedCacheObject } from '@apollo/client';
import createUploadLink from 'apollo-upload-client/public/createUploadLink.js';
import { WebSocketLink } from '@apollo/client/link/ws';
import { getMainDefinition } from '@apollo/client/utilities';
import { onError } from '@apollo/client/link/error';
import { getJwtToken } from '../libs/auth';
import { TokenRefreshLink } from 'apollo-link-token-refresh';
let apolloClient: ApolloClient<NormalizedCacheObject>; // yaratilgan Apollo Client instance saqlaydi

function getHeaders() {
	// jwt token tayyorlash
	const headers = {} as HeadersInit; // Bosh object yaratilyapti typScript type HTTP ifodalashda
	const token = getJwtToken(); // jwt token chaqirilyapti
	// @ts-ignore
	if (token) headers['Authorization'] = `Bearer ${token}`; //agar token mavjud bulsa Autherization headerga qushladi
	return headers; //NATIJA=====>> Author+Bearer token.....jbrish
	// vazifasi jwt token olib authorization ga qushib beradi
}

const tokenRefreshLink = new TokenRefreshLink({
	//token refresh link instance yaratilmoqda
	accessTokenField: 'accessToken', //yangi token mana shu accessToken field kutiladi
	isTokenValidOrUndefined: () => {
		// bu token yaroqli yoki yuqligini tekshiradi
		return true;
	}, // @ts-ignore
	fetchAccessToken: () => {
		// buyerda biz refresh token orqali yangi token olishimiz kerak edi
		// execute refresh token
		return null;
	},
});

function createIsomorphicLink() {
	//Browser muhitda ishlay oladigan Apollo link
	if (typeof window !== 'undefined') {
		//maqasad browser tegishli code ni serverda ishlatmaslik
		//agar browserda bo'lsak <<< >>> yoki backentda brauzer yuq chunki code serverda yurshi mumkin
		const authLink = new ApolloLink((operation, forward) => {
			//Authentication middleware
			//ApolloLink----> Request ustida ishlash imkonni beradi
			//operation----->GraphQL operatsiyasi : Query :Mutation :Subscription
			//forward-------> requestni keyingi linkga uzatadi
			operation.setContext(({ headers = {} }) => ({
				//setContext ma'lumotni uzgartiradi
				// headers bush bulsa bo'sh object ishlatiladi
				headers: {
					...headers, //eski headerlarni saqlaydi
					...getHeaders(), // JWT Authorization headerni oladi
				},
			}));
			console.warn('requesting.. ', operation); //consolega malumot beradi
			return forward(operation); //keyingi linkga request uzatilishi
		});

		//==============Hulosa authLink HTTP requestga JWT qushish uchun hizmat qiladi =====

		//HTTP orqali bachent bilan Aloqa
		// @ts-ignore

		const link = new createUploadLink({
			//bu graphQL multipart/form-data kurnishda ketadi
			uri: process.env.REACT_APP_API_GRAPHQL_URL,
		}); //graphQl end poin tolinyapti

		/* WEBSOCKET SUBSCRIPTION LINK */
		//Subscription uchun
		const wsLink = new WebSocketLink({
			uri: process.env.REACT_APP_API_WS ?? 'ws://127.0.0.1:3007',
			options: {
				reconnect: false, //auto qayta ulanish o'chadi
				timeout: 30000, //server------>>>Client
				connectionParams: () => {
					//birinchi surovda token qushib yuboriladi
					return { headers: getHeaders() };
				},
			},
		});

		const errorLink = onError(({ graphQLErrors, networkError, response }) => {
			// ikki hil error bor graphQl va Network
			if (graphQLErrors) {
				graphQLErrors.map(({ message, locations, path, extensions }) =>
					// xato matn, qaysi qatorda xato, qaysi API , yana qushimcha xatolar
					console.log(`[GraphQL error]: Message: ${message}, Location: ${locations}, Path: ${path}`),
				);
			}
			if (networkError) console.log(`[Network error]: ${networkError}`);
			// @ts-ignore
			if (networkError?.statusCode === 401) {
			}
		});

		const splitLink = split(
			//request turni tanlaydi--->Consdition,true, false
			({ query }) => {
				const definition = getMainDefinition(query);
				return definition.kind === 'OperationDefinition' && definition.operation === 'subscription';
				//operation bo'lish kerak yoki subscription
				//Ikkalsiham true bulsa ----wsLink
				//false bulsa concat yani ikki link ketma ket joylaydi
			},
			wsLink,
			authLink.concat(link), //JWT token + Link serverga yuboradi
		);

		return from([errorLink, tokenRefreshLink, splitLink]); //from link birlashtiradi--->> xatolik kuzatadi, tokenrefesh qiladi, HTTP yoki WebSocket
	}
}

function createApolloClient() {
	//Apollo Client yaratiladi
	return new ApolloClient({
		ssrMode: typeof window === 'undefined', //server side rendering serverdamiz
		link: createIsomorphicLink(), //Tepadagi barcha linklarni bog'laymiz ham serverda ham brauzerda
		cache: new InMemoryCache(), // bu JavaScript yani RAM da
		resolvers: {}, //bu faqat clientdagi ma'lumotlar
	});
}
///====== Har bir surov uchun yangi client kerak ushani uchun bu Function

export function initializeApollo(initialState = null) {
	const _apolloClient = apolloClient ?? createApolloClient();
	if (initialState) _apolloClient.cache.restore(initialState); // agar oldindan cashe ma'lumotlari kelgan bulsa ularni tiklaydi
	if (typeof window === 'undefined') return _apolloClient; //agar server muhiti bulsa client qaytaradi
	if (!apolloClient) apolloClient = _apolloClient;

	return _apolloClient;
}

export function useApollo(initialState: any) {
	return useMemo(() => initializeApollo(initialState), [initialState]); //initial state uzgarsa initialize apolo qayta hisoblanadi
}
//initialState bu eski olingan apollo cashe
/**
import { ApolloClient, InMemoryCache, createHttpLink } from "@apollo/client";

// No Subscription required for develop process

const httpLink = createHttpLink({
  uri: "http://localhost:3007/graphql",
});

const client = new ApolloClient({
  link: httpLink,
  cache: new InMemoryCache(),
});

export default client;
*/
